"""In-process chat limits.

These counters live in this process. They are enough for one backend instance.
Two instances would each allow a full minute of traffic, so a visitor could
send twice the intended number of questions. A shared limit needs a store every
instance can read, such as Redis, using the same 10-per-minute and 2-stream
rules. This process does not add that store.
"""

import threading
import time
from collections import deque

WINDOW_SECONDS = 60.0
REQUESTS_PER_WINDOW = 10
STREAMS_PER_IP = 2


class RequestGate:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._hits: dict[str, deque[float]] = {}
        self._streams: dict[str, int] = {}
        self.now = time.monotonic

    def admit(self, ip: str, *, stream: bool, enabled: bool) -> tuple[bool, bool, str]:
        """Return whether the request may run, whether it holds a stream slot, and why it was denied.

        Disabled gates allow every request and hold no slot. A stream turned
        away because two are already open still uses one place in the minute.
        A request that is already over the minute is turned away without
        storing another timestamp.
        """
        if not enabled:
            return True, False, ""
        current = self.now()
        with self._lock:
            hits = self._hits.setdefault(ip, deque())
            while hits and current - hits[0] >= WINDOW_SECONDS:
                hits.popleft()
            if len(hits) >= REQUESTS_PER_WINDOW:
                return False, False, "rate"
            hits.append(current)
            if not stream:
                return True, False, ""
            if self._streams.get(ip, 0) >= STREAMS_PER_IP:
                return False, False, "concurrency"
            self._streams[ip] = self._streams.get(ip, 0) + 1
            return True, True, ""

    def release_stream(self, ip: str) -> None:
        with self._lock:
            count = self._streams.get(ip, 0) - 1
            if count <= 0:
                self._streams.pop(ip, None)
            else:
                self._streams[ip] = count

    def stream_count(self, ip: str) -> int:
        with self._lock:
            return self._streams.get(ip, 0)

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()
            self._streams.clear()
        self.now = time.monotonic


request_gate = RequestGate()
