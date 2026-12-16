"""Tests for /health, /health/ready, lifespan startup, and safe error handling."""

import httpx
import pytest
from app.core.config import Settings
from app.main import create_app
from fastapi import FastAPI

from tests.conftest import (
    make_healthy_engine,
    make_healthy_redis,
    make_unhealthy_engine,
    make_unhealthy_redis,
)


async def test_app_startup_and_lifespan(test_settings: Settings) -> None:
    """Application factory and lifespan initialize and dispose resources cleanly."""
    app = create_app(test_settings)
    assert isinstance(app, FastAPI)
    async with app.router.lifespan_context(app):
        assert hasattr(app.state, "db_engine")
        assert hasattr(app.state, "redis_client")
        assert app.state.settings.app_env == "test"


async def test_health_endpoint_returns_liveness(client: httpx.AsyncClient) -> None:
    """GET /health returns consistent envelope with liveness status."""
    response = await client.get("/health")

    assert response.status_code == 200
    assert "X-Request-ID" in response.headers
    body = response.json()
    assert body["status"] == "success"
    assert body["data"] == {"service": "CareOS Saathi API", "healthy": True}
    assert body["meta"]["version"] == "0.1.0-test"
    assert body["meta"]["environment"] == "test"


async def test_readiness_endpoint_returns_200_when_dependencies_are_healthy(
    client: httpx.AsyncClient,
) -> None:
    """GET /health/ready reports ok status for both PostgreSQL and Redis."""
    response = await client.get("/health/ready")

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "success"
    assert body["data"]["ready"] is True
    assert body["data"]["dependencies"]["database"]["status"] == "ok"
    assert body["data"]["dependencies"]["redis"]["status"] == "ok"
    assert isinstance(body["data"]["dependencies"]["database"]["latencyMs"], float)
    assert isinstance(body["data"]["dependencies"]["redis"]["latencyMs"], float)


@pytest.mark.parametrize(
    ("db_ok", "redis_ok", "expected_db_status", "expected_redis_status"),
    [
        (False, True, "unavailable", "ok"),
        (True, False, "ok", "unavailable"),
        (False, False, "unavailable", "unavailable"),
    ],
)
async def test_readiness_endpoint_returns_503_when_dependency_fails(
    test_settings: Settings,
    db_ok: bool,
    redis_ok: bool,
    expected_db_status: str,
    expected_redis_status: str,
) -> None:
    """GET /health/ready returns 503 without leaking internal connection errors."""
    app = create_app(test_settings)
    app.state.db_engine = make_healthy_engine() if db_ok else make_unhealthy_engine()
    app.state.redis_client = make_healthy_redis() if redis_ok else make_unhealthy_redis()

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as ac:
        response = await ac.get("/health/ready")

    assert response.status_code == 503
    body = response.json()
    assert body["status"] == "error"
    assert body["data"]["ready"] is False
    assert body["data"]["dependencies"]["database"]["status"] == expected_db_status
    assert body["data"]["dependencies"]["redis"]["status"] == expected_redis_status
    assert "unreachable" not in response.text


async def test_unhandled_exception_returns_safe_error_envelope(
    test_settings: Settings,
) -> None:
    """Unhandled exceptions never expose stack traces or secret details."""
    app = create_app(test_settings)

    @app.get("/_test/boom")
    async def boom() -> None:
        raise RuntimeError("sensitive internal detail: secret_key=xyz")

    transport = httpx.ASGITransport(app=app, raise_app_exceptions=False)
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as ac:
        response = await ac.get("/_test/boom")

    assert response.status_code == 500
    body = response.json()
    assert body["status"] == "error"
    assert body["error"]["code"] == "INTERNAL_SERVER_ERROR"
    assert "secret_key" not in response.text
    assert "RuntimeError" not in response.text
