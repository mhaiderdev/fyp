from fastapi import APIRouter

from app.config import get_settings
from app.schemas.health import HealthResponse
from app.services.model_registry import model_registry

router = APIRouter()


@router.get("/health", response_model=HealthResponse)
def get_health() -> HealthResponse:
    settings = get_settings()
    return HealthResponse(
        service=settings.ml_service_name,
        status="ok",
        phase=1,
        model_ready=model_registry.model_ready,
        detail=model_registry.status_detail(),
    )
