from __future__ import annotations

from fastapi import APIRouter, HTTPException, status

from app.core.config import settings
from app.models.schemas import AnalyzeRequest, AnalyzeResponse, HealthResponse
from app.services.extraction_service import (
    AnalysisPipelineService,
    ConsistencyValidationError,
)
from app.services.llm_service import LLMServiceError

router = APIRouter(prefix="/api", tags=["BriefReady"])


@router.get("/health", response_model=HealthResponse)
async def health_check() -> HealthResponse:
    provider = settings.effective_provider()
    return HealthResponse(
        status="ok",
        service="BriefReady API",
        version="0.2.0",
        provider=provider,
        model=settings.active_model_name(),
        mode="demo" if provider == "demo" else "live",
        max_request_chars=settings.max_request_chars,
    )


@router.post("/analyze", response_model=AnalyzeResponse)
async def analyze_request(payload: AnalyzeRequest) -> AnalyzeResponse:
    if len(payload.request_text) > settings.max_request_chars:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=(
                f"Project request exceeds the maximum allowed length of "
                f"{settings.max_request_chars:,} characters."
            ),
        )

    pipeline = AnalysisPipelineService()
    try:
        return await pipeline.analyze(payload.request_text)
    except LLMServiceError as exc:
        raise HTTPException(
            status_code=exc.status_code,
            detail=exc.message,
        ) from exc
    except ConsistencyValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(exc),
        ) from exc
