"""Model registry placeholder for Phase 1.

ETA models are loaded and evaluated in a later phase. This module reports readiness
honestly so callers never assume a trained model exists.
"""


class ModelRegistry:
    def __init__(self) -> None:
        self._model_ready = False

    @property
    def model_ready(self) -> bool:
        return self._model_ready

    def status_detail(self) -> str:
        if self._model_ready:
            return "ETA model loaded (verify /model-info for dataset provenance)"
        return "No ETA model loaded yet."


model_registry = ModelRegistry()
