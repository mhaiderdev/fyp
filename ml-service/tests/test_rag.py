from app.services.rag_retriever import RagRetrieverService


def test_tfidf_rag_retrieves_boarding_knowledge():
    service = RagRetrieverService()
    service.reload()
    assert service.ready is True
    results = service.retrieve("how does boarding QR scan work?", top_k=3)
    assert results
    assert any("board" in r["title"].lower() or "qr" in r["text"].lower() for r in results)
    assert results[0]["score"] > 0


def test_tfidf_rag_role_filter_allows_student_docs():
    service = RagRetrieverService()
    service.reload()
    results = service.retrieve("guardian WhatsApp location alert", top_k=3, role="STUDENT_STAFF")
    assert results
    assert results[0]["id"] in {"whatsapp-guardian", "boarding-qr", "assistant-privacy"}
