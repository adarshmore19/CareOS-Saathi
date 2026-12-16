"""Real cryptographic tests for Supabase JWT verification (HS256 and RS256 JWKS)."""

from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import uuid4

import httpx
import jwt
from app.core.config import Settings
from app.core.security import JWKSKeyProvider
from app.main import create_app
from cryptography.hazmat.primitives.asymmetric import rsa
from jwt.algorithms import RSAAlgorithm


def _make_jwt_settings(secret: str = "test-jwt-secret-at-least-32-bytes-long") -> Settings:
    return Settings(
        _env_file=None,
        app_env="test",
        api_version="0.1.0-test",
        log_level="WARNING",
        cors_origins=["http://localhost:3000"],
        database_url="postgresql+asyncpg://postgres:postgres@127.0.0.1:54322/postgres",
        redis_url="redis://127.0.0.1:6379/0",
        supabase_url="http://127.0.0.1:54321",
        supabase_anon_key="test-anon-key",
        supabase_jwt_secret=secret,
        jwt_audience="authenticated",
        jwt_verify_issuer=True,
    )


def _issue_hs256_token(
    *,
    user_id: str,
    secret: str,
    email: str = "elder@example.com",
    aud: str = "authenticated",
    iss: str = "http://127.0.0.1:54321/auth/v1",
    exp_delta: timedelta = timedelta(minutes=15),
) -> str:
    now = datetime.now(UTC)
    payload = {
        "sub": user_id,
        "email": email,
        "role": "authenticated",
        "aud": aud,
        "iss": iss,
        "iat": int(now.timestamp()),
        "exp": int((now + exp_delta).timestamp()),
    }
    return jwt.encode(payload, secret, algorithm="HS256")


async def test_valid_hs256_jwt_authenticates_session() -> None:
    """Valid HS256 token passes signature, audience, issuer, and expiry validation."""
    secret = "test-jwt-secret-at-least-32-bytes-long"
    settings = _make_jwt_settings(secret)
    app = create_app(settings)
    user_id = str(uuid4())
    token = _issue_hs256_token(user_id=user_id, secret=secret)

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as ac:
        res = await ac.get("/api/v1/auth/session", headers={"Authorization": f"Bearer {token}"})

    assert res.status_code == 200
    body = res.json()
    assert body["data"]["userId"] == user_id
    assert body["data"]["email"] == "elder@example.com"


async def test_valid_rs256_jwks_jwt_authenticates_session() -> None:
    """Valid RS256 token is verified via cached JWKS public key resolution."""
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    public_jwk = RSAAlgorithm.to_jwk(private_key.public_key(), as_dict=True)
    public_jwk["kid"] = "test-rsa-key-1"
    public_jwk["use"] = "sig"
    public_jwk["alg"] = "RS256"

    settings = _make_jwt_settings()
    app = create_app(settings)

    class StaticJWKSProvider(JWKSKeyProvider):
        async def _refresh_keys(self) -> None:
            self._keys_by_kid = {"test-rsa-key-1": RSAAlgorithm.from_jwk(public_jwk)}
            self._expires_at = float("inf")

    app.state.jwks_provider = StaticJWKSProvider(
        "http://127.0.0.1:54321/auth/v1/.well-known/jwks.json"
    )
    user_id = str(uuid4())
    now = datetime.now(UTC)
    token = jwt.encode(
        {
            "sub": user_id,
            "email": "family@example.com",
            "role": "authenticated",
            "aud": "authenticated",
            "iss": "http://127.0.0.1:54321/auth/v1",
            "iat": int(now.timestamp()),
            "exp": int((now + timedelta(minutes=15)).timestamp()),
        },
        private_key,
        algorithm="RS256",
        headers={"kid": "test-rsa-key-1"},
    )

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as ac:
        res = await ac.get("/api/v1/auth/session", headers={"Authorization": f"Bearer {token}"})

    assert res.status_code == 200
    assert res.json()["data"]["userId"] == user_id


async def test_missing_invalid_expired_and_tampered_jwts_are_rejected() -> None:
    """Missing, expired, wrong-secret, wrong-aud, wrong-iss, and alg=none tokens return 401."""
    secret = "test-jwt-secret-at-least-32-bytes-long"
    settings = _make_jwt_settings(secret)
    app = create_app(settings)
    user_id = str(uuid4())

    expired_tok = _issue_hs256_token(
        user_id=user_id, secret=secret, exp_delta=timedelta(minutes=-5)
    )
    wrong_secret_tok = _issue_hs256_token(
        user_id=user_id, secret="wrong-secret-key-at-least-32-bytes"
    )
    wrong_aud_tok = _issue_hs256_token(user_id=user_id, secret=secret, aud="anon")
    wrong_iss_tok = _issue_hs256_token(
        user_id=user_id, secret=secret, iss="https://attacker.example/auth/v1"
    )
    alg_none_tok = jwt.encode(
        {"sub": user_id, "aud": "authenticated", "exp": 9999999999},
        None,
        algorithm="none",
    )

    bad_tokens: list[tuple[str, dict[str, Any]]] = [
        ("missing", {}),
        ("malformed", {"Authorization": "Bearer not-a-jwt"}),
        ("expired", {"Authorization": f"Bearer {expired_tok}"}),
        ("wrong_secret", {"Authorization": f"Bearer {wrong_secret_tok}"}),
        ("wrong_audience", {"Authorization": f"Bearer {wrong_aud_tok}"}),
        ("wrong_issuer", {"Authorization": f"Bearer {wrong_iss_tok}"}),
        ("alg_none", {"Authorization": f"Bearer {alg_none_tok}"}),
    ]

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as ac:
        for label, headers in bad_tokens:
            res = await ac.get("/api/v1/auth/session", headers=headers)
            assert res.status_code == 401, f"Expected 401 for {label}, got {res.status_code}"
            assert res.json()["error"]["code"] == "UNAUTHORIZED"
