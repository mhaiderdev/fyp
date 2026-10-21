from __future__ import annotations

import json
import math
import random
from datetime import datetime, timezone
from pathlib import Path

MODELS_DIR = Path(__file__).resolve().parents[2] / "models"
MODELS_DIR.mkdir(parents=True, exist_ok=True)
META_PATH = MODELS_DIR / "eta_model_meta.json"
MODEL_PATH = MODELS_DIR / "eta_model.joblib"

FEATURE_COLUMNS = [
    "remaining_distance_m",
    "recent_speed_mps",
    "hour_of_day",
    "day_of_week",
    "historical_segment_avg_s",
]

try:
    import joblib
    import numpy as np
    import pandas as pd
    from sklearn.ensemble import RandomForestRegressor
    from sklearn.linear_model import LinearRegression
    from sklearn.metrics import mean_absolute_error, mean_squared_error
    from sklearn.model_selection import train_test_split
    from sklearn.pipeline import Pipeline
    from sklearn.preprocessing import StandardScaler

    SKLEARN_AVAILABLE = True
except Exception:  # noqa: BLE001
    SKLEARN_AVAILABLE = False


def generate_synthetic_dataset(n: int = 800):
    """Clearly synthetic development data — not real LGU bus observations."""
    if not SKLEARN_AVAILABLE:
        raise RuntimeError("scikit-learn stack not installed")
    rng = np.random.default_rng(42)
    remaining = rng.uniform(200, 12000, n)
    speed = rng.uniform(2, 16, n)
    hour = rng.integers(6, 22, n)
    dow = rng.integers(0, 7, n)
    hist = remaining / rng.uniform(5, 12, n)
    target = remaining / np.clip(speed, 1, None) * rng.uniform(0.85, 1.25, n)
    target = target + (hour >= 17).astype(float) * 90 + rng.normal(0, 40, n)
    target = np.clip(target, 60, None)
    return pd.DataFrame(
        {
            "remaining_distance_m": remaining,
            "recent_speed_mps": speed,
            "hour_of_day": hour,
            "day_of_week": dow,
            "historical_segment_avg_s": hist,
            "remaining_travel_seconds": target,
            "dataset_label": "synthetic_development",
        }
    )


def train_and_select(df=None) -> dict:
    if not SKLEARN_AVAILABLE:
        meta = {
            "dataset": "heuristic_fallback",
            "dataset_note": "scikit-learn unavailable (install pandas/numpy/scikit-learn/joblib). Using documented distance/speed heuristic.",
            "trained_at": datetime.now(timezone.utc).isoformat(),
            "features": FEATURE_COLUMNS,
            "target": "remaining_travel_seconds",
            "candidates": {
                "heuristic_distance_speed": {
                    "mae_seconds": None,
                    "mae_minutes": None,
                    "note": "No held-out MAE until sklearn stack is installed",
                }
            },
            "selected": {
                "model_id": "heuristic_distance_speed",
                "mae_seconds": None,
                "mae_minutes": None,
            },
        }
        META_PATH.write_text(json.dumps(meta, indent=2), encoding="utf-8")
        return meta

    data = df if df is not None else generate_synthetic_dataset()
    required = FEATURE_COLUMNS + ["remaining_travel_seconds"]
    missing = [c for c in required if c not in data.columns]
    if missing:
        raise ValueError(f"Dataset missing columns: {missing}")
    clean = data.copy()
    clean["recent_speed_mps"] = clean["recent_speed_mps"].fillna(clean["recent_speed_mps"].median())
    clean["historical_segment_avg_s"] = clean["historical_segment_avg_s"].fillna(
        clean["historical_segment_avg_s"].median()
    )
    clean = clean[(clean["recent_speed_mps"] <= 40) & (clean["remaining_distance_m"] >= 0)]
    if len(clean) < 50:
        raise ValueError("Dataset too small after cleaning")

    X = clean[FEATURE_COLUMNS]
    y = clean["remaining_travel_seconds"]
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)

    baseline_pred = X_test["historical_segment_avg_s"].to_numpy()
    baseline_mae = float(mean_absolute_error(y_test, baseline_pred))
    baseline_rmse = float(math.sqrt(mean_squared_error(y_test, baseline_pred)))

    candidates = {
        "linear_regression": Pipeline(
            [("scaler", StandardScaler()), ("model", LinearRegression())]
        ),
        "random_forest": RandomForestRegressor(
            n_estimators=120, random_state=42, min_samples_leaf=2
        ),
    }

    results = {
        "baseline_historical_avg": {
            "mae_seconds": baseline_mae,
            "rmse_seconds": baseline_rmse,
            "mae_minutes": round(baseline_mae / 60, 2),
        }
    }

    best_name = "baseline_historical_avg"
    best_mae = baseline_mae
    best_model = None

    for name, model in candidates.items():
        model.fit(X_train, y_train)
        pred = model.predict(X_test)
        mae = float(mean_absolute_error(y_test, pred))
        rmse = float(math.sqrt(mean_squared_error(y_test, pred)))
        results[name] = {
            "mae_seconds": mae,
            "rmse_seconds": rmse,
            "mae_minutes": round(mae / 60, 2),
        }
        if mae < best_mae:
            best_mae = mae
            best_name = name
            best_model = model

    if best_model is None:
        best_model = Pipeline([("scaler", StandardScaler()), ("model", LinearRegression())])
        best_model.fit(X_train, y_train)
        best_name = "linear_regression"

    joblib.dump(best_model, MODEL_PATH)
    meta = {
        "dataset": "synthetic_development" if df is None else "provided",
        "dataset_note": "Synthetic data is for development only and is NOT real LGU bus data.",
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "features": FEATURE_COLUMNS,
        "target": "remaining_travel_seconds",
        "split": {
            "test_size": 0.2,
            "random_state": 42,
            "n_train": len(X_train),
            "n_test": len(X_test),
        },
        "candidates": results,
        "selected": {
            "model_id": best_name,
            "mae_seconds": best_mae,
            "mae_minutes": round(best_mae / 60, 2),
        },
        "prediction_reference": "Caller-provided reference_time (default: inference time).",
    }
    META_PATH.write_text(json.dumps(meta, indent=2), encoding="utf-8")
    return meta


class EtaModelService:
    def __init__(self) -> None:
        self.model = None
        self.meta: dict | None = None
        self.reload()

    def reload(self) -> None:
        if SKLEARN_AVAILABLE and MODEL_PATH.exists() and META_PATH.exists():
            self.model = joblib.load(MODEL_PATH)
            self.meta = json.loads(META_PATH.read_text(encoding="utf-8"))
        else:
            self.meta = train_and_select()
            if SKLEARN_AVAILABLE and MODEL_PATH.exists():
                self.model = joblib.load(MODEL_PATH)
            else:
                self.model = "heuristic"

    @property
    def ready(self) -> bool:
        return self.model is not None

    def predict(self, features: dict) -> dict:
        if not self.ready:
            raise RuntimeError("Model not ready")

        distance = float(features["remaining_distance_m"])
        speed = float(features["recent_speed_mps"] or 0) or 8.0
        hist = features.get("historical_segment_avg_s")
        hour = int(features["hour_of_day"])

        if self.model == "heuristic" or not SKLEARN_AVAILABLE:
            rush = 1.15 if hour >= 17 else 1.0
            seconds = max(60.0, (distance / max(speed, 1.0)) * rush)
            if hist is not None:
                seconds = 0.6 * seconds + 0.4 * float(hist)
            model_id = "heuristic_distance_speed"
            status = "heuristic"
            warning = "scikit-learn model unavailable; using documented distance/speed heuristic."
        else:
            row = {
                "remaining_distance_m": distance,
                "recent_speed_mps": speed,
                "hour_of_day": hour,
                "day_of_week": int(features["day_of_week"]),
                "historical_segment_avg_s": float(
                    hist if hist is not None else max(60.0, distance / 8.0)
                ),
            }
            X = pd.DataFrame([row], columns=FEATURE_COLUMNS)
            seconds = float(self.model.predict(X)[0])
            model_id = (self.meta or {}).get("selected", {}).get("model_id", "unknown")
            status = "model"
            warning = "Trained on synthetic development data unless a real dataset was provided."

        seconds = max(60.0, seconds)
        rounded = int(round(seconds / 15.0) * 15)
        reference = features.get("reference_time")
        arrival = None
        if reference:
            try:
                ref = datetime.fromisoformat(reference.replace("Z", "+00:00"))
                arrival = datetime.fromtimestamp(ref.timestamp() + rounded, tz=timezone.utc).isoformat()
            except ValueError:
                arrival = None

        return {
            "predicted_remaining_seconds": rounded,
            "predicted_arrival_at": arrival,
            "target_stop_id": features["target_stop_id"],
            "model_id": model_id,
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "status": status,
            "warning": warning,
        }


eta_model_service = EtaModelService()
