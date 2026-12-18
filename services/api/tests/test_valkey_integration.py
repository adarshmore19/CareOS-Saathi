"""Native local Valkey (Redis-compatible) unit fallback and live integration tests."""

import os
from unittest.mock import AsyncMock
from uuid import uuid4

import pytest
from app.core.rate_limit import RateLimiter
from app.core.redis import check_redis_health
from app.services.reminder_service import _acquire_sync_lock, _release_sync_lock
from redis.asyncio import Redis


async def test_valkey_health_and_sync_lock_fallback_when_unavailable() -> None:
    """Verify Valkey outage never crashes reminder sync locking or rate limiting."""
    broken_client = AsyncMock()
    broken_client.ping = AsyncMock(side_effect=ConnectionError("Valkey down"))
    broken_client.set = AsyncMock(side_effect=ConnectionError("Valkey down"))
    broken_client.incr = AsyncMock(side_effect=ConnectionError("Valkey down"))

    health = await check_redis_health(broken_client)
    assert health.status == "unavailable"

    elder_id = uuid4()
    # Graceful fallback returns True rather than breaking care operations
    assert await _acquire_sync_lock(broken_client, elder_id) is True

    limiter = RateLimiter(broken_client)
    await limiter.enforce(f"test:{elder_id}", max_requests=2, window_seconds=60)


async def test_valkey_lock_acquisition_and_release_mocked() -> None:
    """Verify mutex semantics using Redis SET NX EX and DEL."""
    client = AsyncMock()
    client.set = AsyncMock(side_effect=[True, None])
    client.delete = AsyncMock(return_value=1)
    elder_id = uuid4()

    assert await _acquire_sync_lock(client, elder_id) is True
    assert await _acquire_sync_lock(client, elder_id) is False
    await _release_sync_lock(client, elder_id)
    client.delete.assert_awaited_once_with(f"careos:reminder_sync:{elder_id}")


async def test_live_native_valkey_operations_and_lock() -> None:
    """Execute live PING, SET, GET, TTL, DEL, and lock checks against native local Valkey."""
    valkey_url = os.environ.get("TEST_VALKEY_URL", "redis://127.0.0.1:6379/0")
    client = Redis.from_url(
        valkey_url,
        decode_responses=True,
        socket_connect_timeout=1.0,
        socket_timeout=1.0,
    )
    try:
        pong = await client.ping()
    except Exception as exc:
        await client.aclose()
        pytest.skip(f"Native Valkey unavailable at {valkey_url} ({type(exc).__name__}); BLOCKED.")

    key = f"careos:valkey:test:{uuid4()}"
    elder_id = uuid4()
    try:
        assert pong is True
        await client.set(key, "ok", ex=30)
        assert await client.get(key) == "ok"
        assert (await client.ttl(key)) > 0
        assert await client.delete(key) == 1
        assert await client.get(key) is None

        assert await _acquire_sync_lock(client, elder_id) is True
        assert await _acquire_sync_lock(client, elder_id) is False
        await _release_sync_lock(client, elder_id)
        assert await _acquire_sync_lock(client, elder_id) is True
    finally:
        await client.delete(key, f"careos:reminder_sync:{elder_id}")
        await client.aclose()
