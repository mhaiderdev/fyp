from pydantic import BaseModel, Field


class PredictEtaRequest(BaseModel):
    remaining_distance_m: float = Field(ge=0)
    recent_speed_mps: float | None = Field(default=None, ge=0)
    route_id: str | None = None
    hour_of_day: int = Field(ge=0, le=23)
    day_of_week: int = Field(ge=0, le=6)
    historical_segment_avg_s: float | None = Field(default=None, ge=0)
    reference_time: str | None = None
    target_stop_id: str


class PredictEtaResponse(BaseModel):
    predicted_remaining_seconds: int
    predicted_arrival_at: str | None
    target_stop_id: str
    model_id: str
    generated_at: str
    status: str
    warning: str | None = None
