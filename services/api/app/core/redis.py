"""Async Redis client lifecycle and readiness probe."""

from time import perf_counter

import structlog
from redis.asyncio import Redis

from app.core.config import Settings
from app.schemas.health import DependencyCheck

logger = structlog.get_logger(__name__)


def create_redis_client(settings: Settings) -> Redis:
    """Create an async Redis client with short connection timeouts."""
    return Redis.from_url(
        settings.redis_url,
        decode_responses=True,
        socket_connect_timeout=2.0,
        socket_timeout=2.0,
    )


async def check_redis_health(client: Redis) -> DependencyCheck:
    """Verify Redis connectivity with a PING command."""
    start = perf_counter()
    try:
        pong = await client.ping()
        if not pong:
            return DependencyCheck(status="unavailable", latency_ms=None)
        latency_ms = round((perf_counter() - start) * 1000, 2)
        return DependencyCheck(status="ok", latency_ms=latency_ms)
    except Exception as exc:
        logger.warning("redis_health_check_failed", error_type=type(exc).__name__)
        return DependencyCheck(status="unavailable", latency_ms=None)
