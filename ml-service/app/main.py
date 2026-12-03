from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from app.api.health import router as health_router
from app.config import get_settings
from app.schemas.eta import PredictEtaRequest, PredictEtaResponse
from app.schemas.rag import RagRetrieveRequest, RagRetrieveResponse
from app.services.eta_model import eta_model_service, train_and_select
from app.services.model_registry import model_registry
from app.services.rag_retriever import rag_retriever_service

settings = get_settings()

app = FastAPI(
    title="LGU Smart AI Bus ML Service",
    description="ETA + TF-IDF RAG retrieval for the transport assistant. Does not modify university accounts, payments, or trips.",
    version="1.1.0",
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
    rag_retriever_service.reload()


@app.get("/")
def root() -> dict[str, str | int]:
    return {
        "service": settings.ml_service_name,
        "phase": 5,
        "docs": "/docs",
        "health": "/health",
        "rag": "/rag/retrieve",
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


@app.get("/rag/info")
def rag_info() -> dict:
    if not rag_retriever_service.ready:
        rag_retriever_service.reload()
    return {
        "ready": rag_retriever_service.ready,
        "meta": rag_retriever_service.meta,
        "note": "Hybrid RAG retriever: TF-IDF + cosine similarity over approved campus-bus docs.",
    }


@app.post("/rag/retrieve", response_model=RagRetrieveResponse)
def rag_retrieve(body: RagRetrieveRequest) -> RagRetrieveResponse:
    if not rag_retriever_service.ready:
        rag_retriever_service.reload()
    if not rag_retriever_service.ready:
        raise HTTPException(status_code=503, detail="RAG retriever not ready")
    results = rag_retriever_service.retrieve(body.query, top_k=body.top_k, role=body.role)
    return RagRetrieveResponse(
        query=body.query,
        results=results,
        retriever="tfidf_cosine",
        ready=True,
        note="Retrieved approved knowledge chunks for grounded assistant answers (no external LLM).",
    )


@app.post("/rag/reindex")
def rag_reindex() -> dict:
    rag_retriever_service.reload()
    if not rag_retriever_service.ready:
        raise HTTPException(status_code=500, detail="Failed to rebuild RAG index")
    return {"ok": True, "meta": rag_retriever_service.meta}
