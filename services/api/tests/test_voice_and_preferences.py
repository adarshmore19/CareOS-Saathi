"""Tests for Module E voice parser, Module F notification preferences, and dev seeder."""

from collections.abc import AsyncIterator
from datetime import UTC, datetime, timedelta
from uuid import UUID, uuid4

import httpx
import jwt
import pytest
from app.core.config import Settings
from app.core.rate_limit import RateLimiter
from app.main import create_app
from app.models import Base, ElderProfile, Profile, UserRole
from scripts.seed_demo import run_seed, seed_synthetic_demo_workspace
from sqlalchemy import event
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

JWT_SECRET = "test-jwt-secret-at-least-32-bytes-long"


def _auth_headers(user_id: UUID, email: str) -> dict[str, str]:
    now = datetime.now(UTC)
    token = jwt.encode(
        {
            "sub": str(user_id),
            "email": email,
            "role": "authenticated",
            "aud": "authenticated",
            "iss": "http://127.0.0.1:54321/auth/v1",
            "iat": int(now.timestamp()),
            "exp": int((now + timedelta(minutes=30)).timestamp()),
        },
        JWT_SECRET,
        algorithm="HS256",
    )
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
async def voice_pref_app() -> AsyncIterator[tuple[httpx.AsyncClient, UUID, UUID, UUID]]:
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")

    @event.listens_for(engine.sync_engine, "connect")
    def _enable_fks(dbapi_connection: object, _record: object) -> None:
        cursor = dbapi_connection.cursor()  # type: ignore[attr-defined]
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    session_factory = async_sessionmaker(bind=engine, class_=AsyncSession, expire_on_commit=False)
    settings = Settings(
        _env_file=None,
        app_env="test",
        api_version="0.1.0-test",
        log_level="WARNING",
        cors_origins=["http://localhost:3000"],
        database_url="postgresql+asyncpg://postgres:postgres@127.0.0.1:54322/postgres",
        redis_url="redis://127.0.0.1:6379/0",
        supabase_url="http://127.0.0.1:54321",
        supabase_jwt_secret=JWT_SECRET,
    )
    app = create_app(settings)
    app.state.db_engine = engine
    app.state.session_factory = session_factory
    app.state.rate_limiter = RateLimiter(None)

    user_id = uuid4()
    other_id = uuid4()
    elder_id = uuid4()

    async with session_factory() as session:
        session.add_all(
            [
                Profile(
                    id=user_id,
                    full_name="Voice User",
                    email="voice@example.com",
                    preferred_language="mr",
                    onboarding_completed=True,
                ),
                Profile(
                    id=other_id,
                    full_name="Other User",
                    email="other-voice@example.com",
                    preferred_language="en",
                    onboarding_completed=True,
                ),
            ]
        )
        await session.flush()
        session.add_all(
            [
                UserRole(user_id=user_id, role="ELDER"),
                UserRole(user_id=other_id, role="ELDER"),
                ElderProfile(
                    id=elder_id,
                    user_id=user_id,
                    created_by_user_id=user_id,
                    full_name="Voice User",
                    preferred_language="mr",
                ),
            ]
        )
        await session.commit()

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as async_client:
        yield async_client, elder_id, user_id, other_id

    await engine.dispose()


async def test_voice_multilingual_interpret_and_notification_preferences(
    voice_pref_app: tuple[httpx.AsyncClient, UUID, UUID, UUID],
) -> None:
    client, elder_id, user_id, other_id = voice_pref_app
    headers = _auth_headers(user_id, "voice@example.com")
    other_headers = _auth_headers(other_id, "other-voice@example.com")

    caps = await client.get("/api/v1/voice/capabilities", headers=headers)
    assert caps.status_code == 200
    assert caps.json()["data"]["supportedLanguages"] == ["en", "hi", "mr"]

    # Marathi medicine query
    mr_resp = await client.post(
        "/api/v1/voice/interpret",
        headers=headers,
        json={"transcript": "माझी औषधे कधी घ्यायची आहेत?", "language": "mr", "elderId": str(elder_id)},
    )
    assert mr_resp.status_code == 200
    assert mr_resp.json()["data"]["intent"] == "VIEW_MEDICATIONS"
    assert mr_resp.json()["data"]["requiresConfirmation"] is False

    # Hindi appointment query
    hi_resp = await client.post(
        "/api/v1/voice/interpret",
        headers=headers,
        json={"transcript": "मेरी अगली डॉक्टर की अपॉइंटमेंट कब है?", "language": "hi"},
    )
    assert hi_resp.status_code == 200
    assert hi_resp.json()["data"]["intent"] == "VIEW_APPOINTMENTS"

    # Mutating English reminder command must require confirmation
    mut_resp = await client.post(
        "/api/v1/voice/interpret",
        headers=headers,
        json={"transcript": "Remind me to take my medication.", "language": "en"},
    )
    assert mut_resp.status_code == 200
    assert mut_resp.json()["data"]["intent"] == "CREATE_MEDICATION_REMINDER"
    assert mut_resp.json()["data"]["requiresConfirmation"] is True

    # Cross-elder IDOR on voice context fails
    bad_voice = await client.post(
        "/api/v1/voice/interpret",
        headers=other_headers,
        json={"transcript": "Show medications", "language": "en", "elderId": str(elder_id)},
    )
    assert bad_voice.status_code == 403

    # Notification preferences read & update
    pref_get = await client.get("/api/v1/notifications/preferences", headers=headers)
    assert pref_get.status_code == 200
    assert pref_get.json()["data"]["documentExpiryAlerts"] is True

    pref_patch = await client.patch(
        "/api/v1/notifications/preferences",
        headers=headers,
        json={"documentExpiryAlerts": False, "quietHoursStart": "22:00", "quietHoursEnd": "07:00"},
    )
    assert pref_patch.status_code == 200
    assert pref_patch.json()["data"]["documentExpiryAlerts"] is False
    assert pref_patch.json()["data"]["quietHoursStart"] == "22:00"


async def test_seed_script_refuses_production_environment(monkeypatch: pytest.MonkeyPatch) -> None:
    """Confirm seed_demo refuses synthetic demo seeding when APP_ENV=production."""
    from app.core.config import get_settings

    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", "real-prod-key-placeholder-check")
    monkeypatch.setenv("SUPABASE_JWT_SECRET", "real-prod-jwt-secret-placeholder-check-123456")
    monkeypatch.setenv("EMAIL_PROVIDER", "smtp")
    monkeypatch.setenv("SMTP_HOST", "smtp.example.com")
    get_settings.cache_clear()
    try:
        with pytest.raises(RuntimeError, match="production"):
            await run_seed(
                schemes_only=False,
                confirm_dev_seed=True,
                demo_password="NonProdTestPassword1",
            )
    finally:
        get_settings.cache_clear()


async def test_seed_synthetic_demo_workspace_is_idempotent() -> None:
    """Confirm seed_synthetic_demo_workspace inserts demo records cleanly with FK enforcement."""
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")

    @event.listens_for(engine.sync_engine, "connect")
    def _enable_fks(dbapi_connection: object, _record: object) -> None:
        cursor = dbapi_connection.cursor()  # type: ignore[attr-defined]
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    session_factory = async_sessionmaker(bind=engine, class_=AsyncSession, expire_on_commit=False)
    async with session_factory() as session:
        await seed_synthetic_demo_workspace(session)
        await session.commit()
        await seed_synthetic_demo_workspace(session)
        await session.commit()

    await engine.dispose()
