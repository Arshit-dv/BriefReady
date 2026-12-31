from __future__ import annotations

from pathlib import Path
from typing import Literal
from pydantic_settings import BaseSettings, SettingsConfigDict


LLMProvider = Literal["openai", "gemini", "anthropic", "openai_compatible", "demo"]
_ENV_FILE = Path(__file__).resolve().parents[2] / ".env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(_ENV_FILE),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    llm_provider: LLMProvider = "demo"

    openai_api_key: str = ""
    openai_model: str = "gpt-4o-mini"

    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"

    anthropic_api_key: str = ""
    anthropic_model: str = "claude-3-5-sonnet-latest"

    openai_compatible_base_url: str = ""
    openai_compatible_api_key: str = ""
    openai_compatible_model: str = ""

    max_request_chars: int = 12000
    llm_timeout_seconds: float = 45.0
    llm_max_retries: int = 2
    enable_demo_fallback_when_no_key: bool = True

    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    def has_configured_api_key(self) -> bool:
        if self.llm_provider == "openai":
            return bool(self.openai_api_key.strip())
        if self.llm_provider == "gemini":
            return bool(self.gemini_api_key.strip())
        if self.llm_provider == "anthropic":
            return bool(self.anthropic_api_key.strip())
        if self.llm_provider == "openai_compatible":
            return bool(
                self.openai_compatible_api_key.strip()
                and self.openai_compatible_base_url.strip()
                and self.openai_compatible_model.strip()
            )
        return False

    def effective_provider(self) -> LLMProvider:
        if self.llm_provider == "demo":
            return "demo"
        if self.has_configured_api_key():
            return self.llm_provider
        if self.enable_demo_fallback_when_no_key:
            return "demo"
        return self.llm_provider

    def active_model_name(self) -> str:
        provider = self.effective_provider()
        if provider == "openai":
            return self.openai_model
        if provider == "gemini":
            return self.gemini_model
        if provider == "anthropic":
            return self.anthropic_model
        if provider == "openai_compatible":
            return self.openai_compatible_model
        return "briefready-deterministic-demo-v1"


settings = Settings()
