from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


ROOT_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    """Server-side application settings loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file=(str(ROOT_DIR / ".env"), str(ROOT_DIR / "backend" / ".env")),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    backend_host: str = "0.0.0.0"
    backend_port: int = 8000
    database_path: str = str(ROOT_DIR / "backend" / "data" / "call_family_more.db")
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"
    auth_secret: str = "cfm-local-dev-secret-change-in-env"

    sarvam_api_key: str = ""
    sarvam_base_url: str = "https://api.sarvam.ai"

    gemini_api_key: str = ""
    openai_api_key: str = ""

    @property
    def cors_origin_list(self) -> List[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def has_sarvam_key(self) -> bool:
        return bool(self.sarvam_api_key and self.sarvam_api_key.strip())

    @property
    def has_llm_key(self) -> bool:
        return bool(
            (self.gemini_api_key and self.gemini_api_key.strip())
            or (self.openai_api_key and self.openai_api_key.strip())
            or self.has_sarvam_key
        )


@lru_cache
def get_settings() -> Settings:
    return Settings()
