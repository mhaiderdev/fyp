from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    ml_service_host: str = "0.0.0.0"
    ml_service_port: int = 8000
    ml_service_name: str = "lgu-smart-ai-bus-ml"
    allow_origins: str = "http://localhost:5173,http://localhost:4000"

    @property
    def origins(self) -> list[str]:
        return [origin.strip() for origin in self.allow_origins.split(",") if origin.strip()]


def get_settings() -> Settings:
    return Settings()
