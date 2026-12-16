"""Sliding/fixed window rate limiting backed by Redis with safe in-process fallback."""

from collections import defaultdict, deque
from time import monotonic

import structlog
from redis.asyncio import Redis

from app.core.exceptions import AppError

logger = structlog.get_logger(__name__)


class RateLimiter:
    """Applies per-key request quotas using Redis or local memory fallback."""

    def __init__(self, redis_client: Redis | None = None) -> None:
        self._redis = redis_client
        self._local_buckets: dict[str, deque[float]] = defaultdict(deque)

    async def enforce(self, key: str, max_requests: int, window_seconds: int) -> None:
        """Raise 429 AppError if key exceeds max_requests within window_seconds."""
        if self._redis is not None:
            try:
                count = await self._redis.incr(key)
                if count == 1:
                    await self._redis.expire(key, window_seconds)
                if count > max_requests:
                    raise AppError(
                        "RATE_LIMIT_EXCEEDED",
                        "Too many requests. Please wait before trying again.",
                        429,
                    )
                return
            except AppError:
                raise
            except Exception as exc:
                logger.warning("rate_limit_redis_fallback", error_type=type(exc).__name__)

        now = monotonic()
        cutoff = now - window_seconds
        bucket = self._local_buckets[key]
        while bucket and bucket[0] < cutoff:
            bucket.popleft()
        if len(bucket) >= max_requests:
            raise AppError(
                "RATE_LIMIT_EXCEEDED",
                "Too many requests. Please wait before trying again.",
                429,
            )
        bucket.append(now)
