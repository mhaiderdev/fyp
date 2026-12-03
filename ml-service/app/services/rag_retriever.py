"""TF-IDF + cosine RAG retriever for LGU Smart AI Bus knowledge.

Chosen for this FYP because:
- works offline (no OpenAI/API key)
- uses the same scikit-learn stack as the ETA service
- returns citable chunks for grounded assistant answers
"""

from __future__ import annotations

import json
from pathlib import Path

import joblib
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

CORPUS_PATH = Path(__file__).resolve().parents[1] / "data" / "rag_corpus.json"
MODEL_PATH = Path(__file__).resolve().parents[2] / "models" / "rag_tfidf.joblib"


class RagRetrieverService:
    def __init__(self) -> None:
        self.ready = False
        self.docs: list[dict] = []
        self.vectorizer: TfidfVectorizer | None = None
        self.matrix = None
        self.meta: dict = {}

    def reload(self) -> None:
        if not CORPUS_PATH.exists():
            self.ready = False
            self.meta = {"error": "rag_corpus.json missing"}
            return

        docs = json.loads(CORPUS_PATH.read_text(encoding="utf-8"))
        if not isinstance(docs, list) or not docs:
            self.ready = False
            self.meta = {"error": "empty corpus"}
            return

        texts = [
            f"{d.get('title', '')}. {d.get('text', '')} {' '.join(d.get('tags') or [])}"
            for d in docs
        ]
        vectorizer = TfidfVectorizer(
            lowercase=True,
            stop_words="english",
            ngram_range=(1, 2),
            min_df=1,
            max_df=0.95,
        )
        matrix = vectorizer.fit_transform(texts)

        MODEL_PATH.parent.mkdir(parents=True, exist_ok=True)
        joblib.dump(
            {"vectorizer": vectorizer, "matrix": matrix, "docs": docs},
            MODEL_PATH,
        )

        self.docs = docs
        self.vectorizer = vectorizer
        self.matrix = matrix
        self.ready = True
        self.meta = {
            "retriever": "tfidf_cosine",
            "documents": len(docs),
            "vocabulary": int(len(vectorizer.vocabulary_)),
            "model_path": str(MODEL_PATH),
        }

    def retrieve(self, query: str, top_k: int = 3, role: str | None = None) -> list[dict]:
        if not self.ready or self.vectorizer is None or self.matrix is None:
            self.reload()
        if not self.ready or self.vectorizer is None or self.matrix is None:
            return []

        q = self.vectorizer.transform([query])
        scores = cosine_similarity(q, self.matrix).ravel()
        order = np.argsort(scores)[::-1]

        results: list[dict] = []
        for idx in order:
            score = float(scores[idx])
            if score <= 0.04:
                continue
            doc = self.docs[int(idx)]
            allowed = doc.get("roles") or []
            if role and allowed and role not in allowed:
                continue
            results.append(
                {
                    "id": doc.get("id", str(idx)),
                    "title": doc.get("title", "Knowledge"),
                    "text": doc.get("text", ""),
                    "score": round(score, 4),
                    "tags": list(doc.get("tags") or []),
                }
            )
            if len(results) >= top_k:
                break
        return results


rag_retriever_service = RagRetrieverService()
