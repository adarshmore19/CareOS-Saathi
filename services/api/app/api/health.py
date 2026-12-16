"""Health and readiness probe endpoints."""

from typing import Annotated

from fastapi import APIRouter, Depends, Response, status
from redis.asyncio import Redis
from sqlalchemy.ext.asyncio import AsyncEngine

from app.api.deps import get_app_settings, get_db_engine, get_redis_client
from app.core.config import Settings
from app.schemas.common import ApiEnvelope
from app.schemas.health import HealthData, ReadinessData
from app.services.health_service import (
    build_api_meta,
    get_liveness_status,
    get_readiness_status,
)

router = APIRouter(tags=["health"])


@router.get("/health", response_model=ApiEnvelope[HealthData])
async def health_check(
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[HealthData]:
    """Liveness probe confirming the API process is responsive."""
    return ApiEnvelope(
        status="success",
        data=get_liveness_status(settings),
        meta=build_api_meta(settings),
    )


@router.get("/health/ready", response_model=ApiEnvelope[ReadinessData])
async def readiness_check(
    response: Response,
    settings: Annotated[Settings, Depends(get_app_settings)],
    db_engine: Annotated[AsyncEngine, Depends(get_db_engine)],
    redis_client: Annotated[Redis, Depends(get_redis_client)],
) -> ApiEnvelope[ReadinessData]:
    """Readiness probe verifying PostgreSQL and Redis connectivity."""
    readiness = await get_readiness_status(settings, db_engine, redis_client)
    if not readiness.ready:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE

    return ApiEnvelope(
        status="success" if readiness.ready else "error",
        data=readiness,
        meta=build_api_meta(settings),
    )
