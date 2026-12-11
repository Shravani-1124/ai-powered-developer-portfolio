"""Request limits that run before a chat body is parsed."""

import ipaddress
import json
from collections.abc import Iterable

MAX_BODY_BYTES = 32 * 1024
TOO_LARGE_BODY = {"detail": "The request is too large."}
UNREADABLE_BODY = {"detail": "The request could not be read."}


class BodySizeLimit:
    """Stop reading once a request passes 32 KB. The response does not echo the body."""

    def __init__(self, app, max_bytes: int = MAX_BODY_BYTES) -> None:
        self.app = app
        self.max_bytes = max_bytes

    async def __call__(self, scope, receive, send) -> None:
        if scope["type"] != "http" or scope["method"] in {"GET", "HEAD", "OPTIONS"}:
            await self.app(scope, receive, send)
            return
        declared = _content_length(scope)
        if declared is not None and declared > self.max_bytes:
            await _json(send, 413, TOO_LARGE_BODY)
            return
        body = bytearray()
        while True:
            message = await receive()
            if message["type"] != "http.request":
                continue
            body.extend(message.get("body", b""))
            if len(body) > self.max_bytes:
                await _json(send, 413, TOO_LARGE_BODY)
                return
            if not message.get("more_body", False):
                break
        payload = bytes(body)
        sent = False

        async def replay():
            nonlocal sent
            if not sent:
                sent = True
                return {"type": "http.request", "body": payload, "more_body": False}
            # Later calls belong to the server, including client disconnect.
            return await receive()

        await self.app(scope, replay, send)


def client_ip(peer: str | None, forwarded_for: str | None, trusted: Iterable[str]) -> str:
    """Use the socket address unless that socket is a trusted proxy.

    A client-supplied X-Forwarded-For list is ignored when the peer is not in
    TRUSTED_PROXIES. When the peer is trusted, the client is the nearest
    address in that list which is not itself a trusted proxy.
    """
    address = (peer or "").strip() or "unknown"
    networks = _networks(trusted)
    if not _in_networks(address, networks):
        return address
    parts = [part.strip() for part in (forwarded_for or "").split(",") if part.strip()]
    for candidate in reversed(parts):
        if _in_networks(candidate, networks):
            continue
        if _ip(candidate) is None:
            return address
        return candidate
    return address


def _content_length(scope) -> int | None:
    for name, value in scope.get("headers", []):
        if name.lower() == b"content-length":
            text = value.decode("latin-1").strip()
            if text.isdigit():
                return int(text)
            return None
    return None


async def _json(send, status: int, payload: dict) -> None:
    body = json.dumps(payload).encode("utf-8")
    await send(
        {
            "type": "http.response.start",
            "status": status,
            "headers": [
                (b"content-type", b"application/json"),
                (b"content-length", str(len(body)).encode("ascii")),
            ],
        }
    )
    await send({"type": "http.response.body", "body": body, "more_body": False})


def _networks(values: Iterable[str]) -> tuple[ipaddress.IPv4Network | ipaddress.IPv6Network, ...]:
    networks = []
    for value in values:
        try:
            networks.append(ipaddress.ip_network(value, strict=False))
        except ValueError:
            continue
    return tuple(networks)


def _in_networks(value: str, networks: tuple[ipaddress.IPv4Network | ipaddress.IPv6Network, ...]) -> bool:
    address = _ip(value)
    if address is None:
        return False
    return any(address in network for network in networks)


def _ip(value: str) -> ipaddress.IPv4Address | ipaddress.IPv6Address | None:
    try:
        return ipaddress.ip_address(value)
    except ValueError:
        return None
