"""
main.py
FastAPI application entrypoint: CORS, global exception handling, router registration,
and the /health probe used by Render.
"""

from __future__ import annotations

import logging
import os
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from db import dispose_engine
from routers.assessment import router as assessment_router
from schemas import ErrorDetail, ErrorResponse
from services.ai_service import RoadmapGenerationError
from services.gap_service import GapAnalysisError

logger = logging.getLogger(__name__)

# localhost:3000 always allowed for local Next.js dev; production origins (Vercel domain)
# are added via env so this file doesn't need to change per environment.
_extra_origins = os.environ.get("ADDITIONAL_CORS_ORIGINS", "")
ALLOWED_ORIGINS = ["http://localhost:3000"] + [
    origin.strip() for origin in _extra_origins.split(",") if origin.strip()
]


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    yield
    await dispose_engine()


app = FastAPI(
    title="GenAI Career & Campus Intelligence Platform API",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _error_response(status_code: int, code: str, message: str) -> JSONResponse:
    body = ErrorResponse(error=ErrorDetail(code=code, message=message))
    return JSONResponse(status_code=status_code, content=body.model_dump(mode="json"))


@app.exception_handler(GapAnalysisError)
async def handle_gap_analysis_error(request: Request, exc: GapAnalysisError) -> JSONResponse:
    message = str(exc)
    if message.startswith("Unknown target role slug"):
        return _error_response(status.HTTP_404_NOT_FOUND, "ROLE_NOT_FOUND", message)
    if message.startswith("No active benchmarks found"):
        return _error_response(
            status.HTTP_422_UNPROCESSABLE_ENTITY, "NO_ACTIVE_BENCHMARKS", message
        )
    logger.error("Unhandled GapAnalysisError: %s", message)
    return _error_response(status.HTTP_500_INTERNAL_SERVER_ERROR, "GAP_ANALYSIS_ERROR", message)


@app.exception_handler(RoadmapGenerationError)
async def handle_roadmap_generation_error(
    request: Request, exc: RoadmapGenerationError
) -> JSONResponse:
    message = str(exc)
    if message.startswith("Unknown target role slug"):
        return _error_response(status.HTTP_404_NOT_FOUND, "ROLE_NOT_FOUND", message)
    logger.error("Unhandled RoadmapGenerationError: %s", message)
    return _error_response(
        status.HTTP_500_INTERNAL_SERVER_ERROR, "ROADMAP_GENERATION_ERROR", message
    )


@app.exception_handler(Exception)
async def handle_unexpected_error(request: Request, exc: Exception) -> JSONResponse:
    logger.exception("Unhandled exception on %s %s", request.method, request.url.path)
    return _error_response(
        status.HTTP_500_INTERNAL_SERVER_ERROR, "INTERNAL_ERROR", "An unexpected error occurred."
    )


app.include_router(assessment_router)


@app.get("/health", tags=["health"])
async def health_check() -> dict[str, str]:
    return {"status": "ok"}
