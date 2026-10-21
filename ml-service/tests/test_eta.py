from app.services.eta_model import EtaModelService, train_and_select


def test_train_and_predict():
    meta = train_and_select()
    assert "selected" in meta
    assert "candidates" in meta
    service = EtaModelService()
    assert service.ready
    result = service.predict(
        {
            "remaining_distance_m": 1200,
            "recent_speed_mps": 8,
            "hour_of_day": 9,
            "day_of_week": 2,
            "historical_segment_avg_s": 150,
            "reference_time": "2026-10-14T08:00:00+00:00",
            "target_stop_id": "stop-1",
        }
    )
    assert result["predicted_remaining_seconds"] >= 60
    assert result["target_stop_id"] == "stop-1"
    assert result["status"] in {"model", "heuristic"}
