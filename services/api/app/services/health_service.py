"""Health and readiness orchestration outside API route handlers."""

import asyncio
from datetime import UTC, datetime

from redis.asyncio import Redis
from sqlalchemy.ext.asyncio import AsyncEngine

from app.core.config import Settings
from app.core.database import check_database_health
from app.core.redis import check_redis_health
from app.schemas.common import ApiMeta
from app.schemas.health import (
    ApiMetadataData,
    HealthData,
    ReadinessData,
    ReadinessDependencies,
)

PLANNED_DOMAINS: list[str] = [
    "auth",
    "elders",
    "care",
    "documents",
    "schemes",
    "applications",
    "notifications",
]


def build_api_meta(settings: Settings) -> ApiMeta:
    """Build consistent response metadata."""
    return ApiMeta(
        version=settings.api_version,
        environment=settings.app_env,
        timestamp=datetime.now(UTC).isoformat(),
    )


def get_liveness_status(settings: Settings) -> HealthData:
    """Return process liveness payload."""
    return HealthData(service=settings.app_name, healthy=True)


async def get_readiness_status(
    settings: Settings,
    db_engine: AsyncEngine,
    redis_client: Redis,
) -> ReadinessData:
    """Probe PostgreSQL and Redis connectivity concurrently."""
    db_check, redis_check = await asyncio.gather(
        check_database_health(db_engine),
        check_redis_health(redis_client),
    )
    ready = db_check.status == "ok" and redis_check.status == "ok"
    return ReadinessData(
        service=settings.app_name,
        ready=ready,
        dependencies=ReadinessDependencies(database=db_check, redis=redis_check),
    )


def get_api_metadata(settings: Settings) -> ApiMetadataData:
    """Return API v1 platform metadata."""
    return ApiMetadataData(
        name=settings.app_name,
        version=settings.api_version,
        environment=settings.app_env,
        supported_languages=["mr", "hi", "en"],
        domains=list(PLANNED_DOMAINS),
    )
