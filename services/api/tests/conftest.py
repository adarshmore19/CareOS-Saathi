"""Shared pytest fixtures for the CareOS Saathi API test suite."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from unittest.mock import AsyncMock, MagicMock

import httpx
import pytest
from app.core.config import Settings
from app.main import create_app


@pytest.fixture
def test_settings() -> Settings:
    """Return isolated test configuration."""
    return Settings(
        app_env="test",
        api_version="0.1.0-test",
        log_level="WARNING",
        cors_origins=["http://localhost:3000"],
        database_url="postgresql+asyncpg://postgres:postgres@127.0.0.1:54322/postgres",
        redis_url="redis://127.0.0.1:6379/0",
        supabase_url="http://127.0.0.1:54321",
        supabase_anon_key="test-anon-key",
    )


def make_healthy_engine() -> MagicMock:
    """Build a mock AsyncEngine whose connect().execute('SELECT 1') succeeds."""
    conn = AsyncMock()
    conn.execute = AsyncMock(return_value=MagicMock())

    @asynccontextmanager
    async def _connect() -> AsyncIterator[AsyncMock]:
        yield conn

    engine = MagicMock()
    engine.connect = _connect
    return engine


def make_unhealthy_engine() -> MagicMock:
    """Build a mock AsyncEngine that raises ConnectionRefusedError."""

    @asynccontextmanager
    async def _connect() -> AsyncIterator[AsyncMock]:
        raise ConnectionRefusedError("postgres unreachable")
        yield AsyncMock()  # pragma: no cover

    engine = MagicMock()
    engine.connect = _connect
    return engine


def make_healthy_redis() -> AsyncMock:
    """Build a mock Redis client returning True on ping()."""
    client = AsyncMock()
    client.ping = AsyncMock(return_value=True)
    return client


def make_unhealthy_redis() -> AsyncMock:
    """Build a mock Redis client raising ConnectionError on ping()."""
    client = AsyncMock()
    client.ping = AsyncMock(side_effect=ConnectionError("redis unreachable"))
    return client


@pytest.fixture
async def client(test_settings: Settings) -> AsyncIterator[httpx.AsyncClient]:
    """Yield an async HTTPX client wired with healthy mock dependencies."""
    app = create_app(test_settings)
    app.state.db_engine = make_healthy_engine()
    app.state.redis_client = make_healthy_redis()

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as async_client:
        yield async_client
