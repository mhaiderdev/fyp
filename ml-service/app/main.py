from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from app.api.health import router as health_router
from app.config import get_settings
from app.schemas.eta import PredictEtaRequest, PredictEtaResponse
from app.services.eta_model import eta_model_service, train_and_select
from app.services.model_registry import model_registry

settings = get_settings()

app = FastAPI(
    title="LGU Smart AI Bus ML Service",
    description="ETA inference service. Does not modify university accounts, payments, or trips.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health_router)


@app.on_event("startup")
def on_startup() -> None:
    eta_model_service.reload()
    model_registry._model_ready = eta_model_service.ready


@app.get("/")
def root() -> dict[str, str | int]:
    return {
        "service": settings.ml_service_name,
        "phase": 5,
        "docs": "/docs",
        "health": "/health",
    }


@app.post("/predict-eta", response_model=PredictEtaResponse)
def predict_eta(body: PredictEtaRequest) -> PredictEtaResponse:
    if not eta_model_service.ready:
        raise HTTPException(status_code=503, detail="ETA model not ready")
    try:
        result = eta_model_service.predict(body.model_dump())
        return PredictEtaResponse(**result)
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/model-info")
def model_info() -> dict:
    return {
        "ready": eta_model_service.ready,
        "meta": eta_model_service.meta,
        "dataset_note": "Synthetic development data is not real LGU operational data.",
    }


@app.get("/evaluation")
def evaluation() -> dict:
    if not eta_model_service.meta:
        raise HTTPException(status_code=404, detail="No evaluation available")
    return eta_model_service.meta


@app.post("/train")
def train() -> dict:
    meta = train_and_select()
    eta_model_service.reload()
    model_registry._model_ready = eta_model_service.ready
    return meta
