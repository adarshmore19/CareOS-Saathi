"""Tests for /api/v1 metadata endpoint and CORS headers."""

import httpx


async def test_api_v1_metadata_endpoint(client: httpx.AsyncClient) -> None:
    """GET /api/v1 returns API metadata, supported languages, and planned domains."""
    response = await client.get("/api/v1")

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "success"
    data = body["data"]
    assert data["name"] == "CareOS Saathi API"
    assert data["version"] == "0.1.0-test"
    assert data["environment"] == "test"
    assert data["supportedLanguages"] == ["mr", "hi", "en"]
    assert data["domains"] == [
        "auth",
        "elders",
        "care",
        "documents",
        "schemes",
        "applications",
        "notifications",
    ]


async def test_cors_allows_configured_origin_and_blocks_unknown(
    client: httpx.AsyncClient,
) -> None:
    """CORS allowlist permits configured frontend origin and omits unknown origins."""
    allowed = await client.options(
        "/api/v1",
        headers={
            "Origin": "http://localhost:3000",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert allowed.headers.get("access-control-allow-origin") == "http://localhost:3000"

    blocked = await client.options(
        "/api/v1",
        headers={
            "Origin": "https://evil.example.com",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert "access-control-allow-origin" not in blocked.headers
