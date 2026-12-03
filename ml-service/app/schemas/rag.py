from pydantic import BaseModel, Field


class RagRetrieveRequest(BaseModel):
    query: str = Field(min_length=1, max_length=1000)
    top_k: int = Field(default=3, ge=1, le=8)
    role: str | None = Field(default=None, max_length=40)


class RagChunk(BaseModel):
    id: str
    title: str
    text: str
    score: float
    tags: list[str] = []


class RagRetrieveResponse(BaseModel):
    query: str
    results: list[RagChunk]
    retriever: str
    ready: bool
    note: str
