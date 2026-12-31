from __future__ import annotations

import json
import logging
import re
from typing import Any

import httpx
from pydantic import ValidationError

from app.core.config import Settings, settings as default_settings
from app.models.schemas import RawExtractionPayload
from app.prompts.extraction_prompt import SYSTEM_PROMPT, build_extraction_user_prompt
from app.services.demo_fixtures import run_deterministic_demo_extraction

logger = logging.getLogger("briefready.llm")


class LLMServiceError(Exception):
    """Base exception for LLM provider failures."""

    def __init__(self, message: str, status_code: int = 502, retryable: bool = True) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.retryable = retryable


class LLMTimeoutError(LLMServiceError):
    def __init__(self, message: str = "The AI provider timed out. Please retry.") -> None:
        super().__init__(message, status_code=504, retryable=True)


class LLMRateLimitError(LLMServiceError):
    def __init__(self, message: str = "The AI provider rate limit was reached. Please wait a moment and retry.") -> None:
        super().__init__(message, status_code=429, retryable=True)


class LLMConfigurationError(LLMServiceError):
    def __init__(self, message: str) -> None:
        super().__init__(message, status_code=503, retryable=False)


class LLMResponseFormatError(LLMServiceError):
    def __init__(self, message: str = "The AI provider returned malformed JSON.") -> None:
        super().__init__(message, status_code=502, retryable=True)


def _extract_json_object(raw_text: str) -> dict[str, Any]:
    """Parse a JSON object from raw model text, stripping markdown code fences if present."""
    cleaned = raw_text.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.IGNORECASE)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    try:
        parsed = json.loads(cleaned)
    except json.JSONDecodeError as exc:
        # Attempt to locate outermost braces.
        start = cleaned.find("{")
        end = cleaned.rfind("}")
        if start == -1 or end == -1 or end <= start:
            raise LLMResponseFormatError(f"Malformed JSON from AI provider: {exc.msg}") from exc
        try:
            parsed = json.loads(cleaned[start : end + 1])
        except json.JSONDecodeError as inner_exc:
            raise LLMResponseFormatError(f"Malformed JSON from AI provider: {inner_exc.msg}") from inner_exc

    if not isinstance(parsed, dict):
        raise LLMResponseFormatError("AI provider response must be a JSON object.")
    return parsed


class LLMService:
    """Provider-independent structured JSON extraction service."""

    def __init__(self, config: Settings | None = None) -> None:
        self.config = config or default_settings

    async def extract_requirements(
        self,
        request_text: str,
        retry_feedback: list[str] | None = None,
    ) -> tuple[RawExtractionPayload, str, str, bool]:
        """Run extraction and return (payload, provider_name, model_name, is_demo)."""
        provider = self.config.effective_provider()
        model = self.config.active_model_name()

        if provider == "demo":
            payload = run_deterministic_demo_extraction(request_text)
            return payload, "demo", model, True

        if not self.config.has_configured_api_key():
            raise LLMConfigurationError(
                f"No API key configured for provider '{self.config.llm_provider}'."
            )

        user_prompt = build_extraction_user_prompt(request_text, retry_feedback)
        last_error: LLMServiceError | None = None
        max_attempts = max(1, self.config.llm_max_retries)

        for attempt in range(1, max_attempts + 1):
            try:
                raw_text = await self._call_provider(provider, model, user_prompt)
                data = _extract_json_object(raw_text)
                payload = RawExtractionPayload.model_validate(data)
                return payload, provider, model, False
            except ValidationError as exc:
                logger.warning("Structured output validation failed on attempt %d.", attempt)
                last_error = LLMResponseFormatError(
                    f"AI provider returned JSON that did not match the required schema: {exc.error_count()} validation error(s)."
                )
            except LLMServiceError as exc:
                logger.warning("LLM provider error on attempt %d: %s", attempt, type(exc).__name__)
                last_error = exc
                if not exc.retryable:
                    break

        assert last_error is not None
        raise last_error

    async def _call_provider(self, provider: str, model: str, user_prompt: str) -> str:
        timeout = httpx.Timeout(self.config.llm_timeout_seconds)
        try:
            async with httpx.AsyncClient(timeout=timeout) as client:
                if provider == "openai":
                    return await self._call_openai_compatible(
                        client=client,
                        base_url="https://api.openai.com/v1",
                        api_key=self.config.openai_api_key,
                        model=model,
                        user_prompt=user_prompt,
                    )
                if provider == "openai_compatible":
                    return await self._call_openai_compatible(
                        client=client,
                        base_url=self.config.openai_compatible_base_url.rstrip("/"),
                        api_key=self.config.openai_compatible_api_key,
                        model=model,
                        user_prompt=user_prompt,
                    )
                if provider == "gemini":
                    return await self._call_gemini(
                        client=client,
                        api_key=self.config.gemini_api_key,
                        model=model,
                        user_prompt=user_prompt,
                    )
                if provider == "anthropic":
                    return await self._call_anthropic(
                        client=client,
                        api_key=self.config.anthropic_api_key,
                        model=model,
                        user_prompt=user_prompt,
                    )
                raise LLMConfigurationError(f"Unsupported LLM provider: {provider}")
        except httpx.TimeoutException as exc:
            raise LLMTimeoutError() from exc
        except httpx.RequestError as exc:
            raise LLMServiceError(f"Could not reach AI provider: {type(exc).__name__}") from exc

    async def _call_openai_compatible(
        self,
        client: httpx.AsyncClient,
        base_url: str,
        api_key: str,
        model: str,
        user_prompt: str,
    ) -> str:
        url = f"{base_url}/chat/completions"
        headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        }
        body = {
            "model": model,
            "temperature": 0.1,
            "response_format": {"type": "json_object"},
            "messages": [
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": user_prompt},
            ],
        }
        response = await client.post(url, headers=headers, json=body)
        if response.status_code == 429:
            raise LLMRateLimitError()
        if response.status_code in (401, 403):
            raise LLMConfigurationError("AI provider authentication failed. Check the backend API key.")
        if response.status_code >= 400:
            raise LLMServiceError(f"AI provider returned HTTP {response.status_code}.")
        payload = response.json()
        return payload["choices"][0]["message"]["content"]

    async def _call_gemini(
        self,
        client: httpx.AsyncClient,
        api_key: str,
        model: str,
        user_prompt: str,
    ) -> str:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
        params = {"key": api_key}
        body = {
            "system_instruction": {"parts": [{"text": SYSTEM_PROMPT}]},
            "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
            "generationConfig": {
                "temperature": 0.1,
                "responseMimeType": "application/json",
            },
        }
        response = await client.post(url, params=params, json=body)
        if response.status_code == 429:
            raise LLMRateLimitError()
        if response.status_code in (401, 403):
            raise LLMConfigurationError("Gemini API authentication failed. Check GEMINI_API_KEY.")
        if response.status_code >= 400:
            raise LLMServiceError(f"Gemini API returned HTTP {response.status_code}.")
        payload = response.json()
        return payload["candidates"][0]["content"]["parts"][0]["text"]

    async def _call_anthropic(
        self,
        client: httpx.AsyncClient,
        api_key: str,
        model: str,
        user_prompt: str,
    ) -> str:
        url = "https://api.anthropic.com/v1/messages"
        headers = {
            "x-api-key": api_key,
            "anthropic-version": "2023-06-01",
            "Content-Type": "application/json",
        }
        body = {
            "model": model,
            "max_tokens": 4096,
            "temperature": 0.1,
            "system": SYSTEM_PROMPT,
            "messages": [{"role": "user", "content": user_prompt}],
        }
        response = await client.post(url, headers=headers, json=body)
        if response.status_code == 429:
            raise LLMRateLimitError()
        if response.status_code in (401, 403):
            raise LLMConfigurationError("Anthropic API authentication failed. Check ANTHROPIC_API_KEY.")
        if response.status_code >= 400:
            raise LLMServiceError(f"Anthropic API returned HTTP {response.status_code}.")
        payload = response.json()
        return payload["content"][0]["text"]
