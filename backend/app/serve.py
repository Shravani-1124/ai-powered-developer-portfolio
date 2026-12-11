"""Production process for Render.

Uvicorn listens on 0.0.0.0 and the platform PORT. Proxy headers are enabled,
and the only addresses allowed to supply them are the ones in TRUSTED_PROXIES.
The process does not read FORWARDED_ALLOW_IPS, so an unrestricted value in
the environment cannot widen that list.
"""

from app.config import ConfigurationError, Settings, get_settings


def uvicorn_options(settings: Settings) -> dict:
    if settings.app_env != "production":
        raise ConfigurationError("The production server requires APP_ENV=production.")
    allow = list(settings.trusted_proxies)
    if not allow or any(item.strip() == "*" for item in allow):
        raise ConfigurationError(
            "TRUSTED_PROXIES must list the Render proxy addresses when APP_ENV is production."
        )
    return {
        "app": "app.main:app",
        "host": "0.0.0.0",
        "port": settings.port,
        "proxy_headers": True,
        "forwarded_allow_ips": allow,
        "reload": False,
    }


def main() -> None:
    import uvicorn

    uvicorn.run(**uvicorn_options(get_settings()))


if __name__ == "__main__":
    main()
