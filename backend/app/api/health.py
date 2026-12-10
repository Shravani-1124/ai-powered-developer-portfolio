from fastapi import APIRouter

from app.config import Settings
from app.schemas.chat import HealthResponse

router = APIRouter()


def health_response(settings: Settings) -> HealthResponse:
    return HealthResponse(status="ok", service=settings.service_name)


@router.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    from app.config import get_settings

    return health_response(get_settings())
