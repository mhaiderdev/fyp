from pydantic import BaseModel


class HealthResponse(BaseModel):
    service: str
    status: str
    phase: int
    model_ready: bool
    detail: str
