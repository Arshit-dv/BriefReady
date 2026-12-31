from __future__ import annotations

import logging
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.routes import router
from app.core.config import settings

# Routine logs omit request bodies and API keys for privacy.
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
logger = logging.getLogger("briefready.app")

app = FastAPI(
    title="BriefReady API",
    description="Evidence first, brief second — structured requirement verification and brief generation.",
    version="0.2.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Accept"],
)


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    logger.error("Unhandled error on %s %s: %s", request.method, request.url.path, type(exc).__name__)
    return JSONResponse(
        status_code=500,
        content={
            "detail": "An unexpected server error occurred during analysis. Please try again."
        },
    )


app.include_router(router)


@app.get("/")
async def root() -> dict[str, str]:
    return {
        "service": "BriefReady API",
        "tagline": "Evidence first, brief second.",
        "docs": "/docs",
        "health": "/api/health",
    }
