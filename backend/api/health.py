"""ThawOrThrow health API endpoint."""
from __future__ import annotations

import os

from fastapi import APIRouter

from backend.common.utils import utc_now
from backend.config.settings import settings

router = APIRouter()


@router.get("/health", tags=["health"])
async def health_check() -> dict:
    """Liveness check — returns OK if the server is running."""
    return {
        "status": "ok",
        "timestamp": utc_now().isoformat(),
        "environment": settings.APP_ENV,
        "mode": (
            "aws-lambda"
            if os.environ.get("AWS_LAMBDA_FUNCTION_NAME") or os.environ.get("LAMBDA_TASK_ROOT")
            else "local"
        ),
        "version": "0.2.0",
    }
