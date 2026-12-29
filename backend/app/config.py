from __future__ import annotations

import socket
from functools import lru_cache
from pathlib import Path
from typing import List, Optional

from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict


BACKEND_DIR = Path(__file__).resolve().parents[1]
ROOT_DIR = BACKEND_DIR.parent


def detect_lan_ip() -> Optional[str]:
    """Detect the active LAN/hotspot IPv4 address without sending network packets."""
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("10.255.255.255", 1))
            ip = s.getsockname()[0]
            if ip and not ip.startswith("127."):
                return ip
    except OSError:
        pass
    try:
        _, _, ips = socket.gethostbyname_ex(socket.gethostname())
        for ip in ips:
            if not ip.startswith("127.") and not ip.startswith("169.254."):
                return ip
    except OSError:
        pass
    return None


class Settings(BaseSettings):
    """Server-side application settings loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file=(str(ROOT_DIR / ".env"), str(BACKEND_DIR / ".env")),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    backend_host: str = "0.0.0.0"
    backend_port: int = 8000
    database_path: str = str(BACKEND_DIR / "data" / "call_family_more.db")
    database_url: str = Field(
        default="",
        validation_alias=AliasChoices("DATABASE_URL", "SUPABASE_DB_URL"),
    )
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"
    cors_origin_regex: str = r"https://.*\.vercel\.app"
    auth_secret: str = "cfm-local-dev-secret-change-in-env"

    sarvam_api_key: str = ""
    sarvam_base_url: str = "https://api.sarvam.ai"

    gemini_api_key: str = ""
    openai_api_key: str = ""

    # Email Delivery: HTTPS Webhook (e.g. free Google Apps Script over port 443) or Gmail SMTP locally
    email_webhook_url: str = Field(
        default="",
        validation_alias=AliasChoices("EMAIL_WEBHOOK_URL", "APPS_SCRIPT_WEBHOOK_URL"),
    )
    email_webhook_secret: str = Field(
        default="",
        validation_alias=AliasChoices("EMAIL_WEBHOOK_SECRET"),
    )
    smtp_host: str = Field(
        default="smtp.gmail.com",
        validation_alias=AliasChoices("SMTP_HOST", "SMTP_SERVER"),
    )
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from_name: str = "Famili"
    smtp_from_email: str = ""
    app_base_url: str = ""

    @property
    def cors_origin_list(self) -> List[str]:
        origins = [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]
        lan_ip = detect_lan_ip()
        if lan_ip:
            lan_origin = f"http://{lan_ip}:3000"
            if lan_origin not in origins:
                origins.append(lan_origin)
        return origins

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

    @property
    def has_postgres(self) -> bool:
        return self.database_url.strip().lower().startswith(
            ("postgres://", "postgresql://")
        )

    @property
    def effective_sender_email(self) -> str:
        return (self.smtp_from_email or self.smtp_user or "").strip()

    @property
    def has_webhook_config(self) -> bool:
        return bool(self.email_webhook_url.strip())

    @property
    def has_smtp_config(self) -> bool:
        return bool(
            self.smtp_host.strip()
            and self.smtp_user.strip()
            and self.smtp_password.strip()
        )

    @property
    def has_email_config(self) -> bool:
        return self.has_webhook_config or self.has_smtp_config

    @property
    def effective_app_url(self) -> str:
        if self.app_base_url.strip():
            return self.app_base_url.strip().rstrip("/")
        lan_ip = detect_lan_ip()
        return f"http://{lan_ip}:3000" if lan_ip else "http://localhost:3000"


@lru_cache
def get_settings() -> Settings:
    return Settings()
