"""Reminder generation idempotency, DST/timezone handling, retries, and missed-recording tests."""

from collections.abc import AsyncIterator
from datetime import UTC, date, datetime, time, timedelta
from uuid import UUID, uuid4
from zoneinfo import ZoneInfo

import httpx
import jwt
import pytest
from app.core.config import Settings
from app.core.rate_limit import RateLimiter
from app.main import create_app
from app.models import (
    Base,
    Medication,
    MedicationLog,
    MedicationSchedule,
    Notification,
    Reminder,
)
from app.services.reminder_service import (
    NEUTRAL_MISSED_BODY,
    NEUTRAL_REMINDER_BODY,
    generate_schedule_occurrences,
    sync_elder_reminders_and_missed,
)
from sqlalchemy import event, select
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
async def rem_app() -> AsyncIterator[tuple[httpx.AsyncClient, async_sessionmaker[AsyncSession]]]:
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
        supabase_anon_key="test-anon-key",
        supabase_jwt_secret=JWT_SECRET,
    )
    app = create_app(settings)
    app.state.db_engine = engine
    app.state.session_factory = session_factory
    app.state.rate_limiter = RateLimiter(None)

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
        yield client, session_factory

    await engine.dispose()


def test_timezone_and_dst_occurrence_generation() -> None:
    """Verify wall-clock 09:00 stays 09:00 local across US spring-forward DST change."""
    sched = MedicationSchedule(
        id=uuid4(),
        medication_id=uuid4(),
        elder_id=uuid4(),
        schedule_type="DAILY",
        scheduled_time=time(9, 0),
        recurrence_config={"times": ["09:00"], "weekdays": [], "interval_days": 1},
        timezone="America/New_York",
        start_date=date(2026, 3, 7),
        end_date=date(2026, 3, 9),
        is_active=True,
        created_by_user_id=uuid4(),
    )
    occurrences = generate_schedule_occurrences(
        sched,
        datetime(2026, 3, 7, 0, 0, tzinfo=UTC),
        datetime(2026, 3, 10, 0, 0, tzinfo=UTC),
    )
    # March 7 is EST (-5 => 14:00Z); March 8 & 9 are EDT (-4 => 13:00Z)
    assert len(occurrences) == 3
    assert occurrences[0] == datetime(2026, 3, 7, 14, 0, tzinfo=UTC)
    assert occurrences[1] == datetime(2026, 3, 8, 13, 0, tzinfo=UTC)
    assert occurrences[2] == datetime(2026, 3, 9, 13, 0, tzinfo=UTC)
    for dt in occurrences:
        assert dt.astimezone(ZoneInfo("America/New_York")).hour == 9


async def test_reminder_idempotency_missed_detection_and_neutral_notifications(
    rem_app: tuple[httpx.AsyncClient, async_sessionmaker[AsyncSession]],
) -> None:
    client, session_factory = rem_app
    elder_uid = uuid4()
    other_uid = uuid4()

    res_a = await client.post(
        "/api/v1/auth/onboarding",
        headers=_auth_headers(elder_uid, "elder.rem@example.com"),
        json={
            "role": "ELDER",
            "fullName": "Lata Kulkarni",
            "preferredLanguage": "en",
            "acceptedPrivacyConsent": True,
            "elderProfile": {"fullName": "Lata Kulkarni", "preferredLanguage": "en"},
        },
    )
    assert res_a.status_code == 201
    elder_id = UUID(res_a.json()["data"]["elderProfile"]["id"])

    await client.post(
        "/api/v1/auth/onboarding",
        headers=_auth_headers(other_uid, "other.user@example.com"),
        json={
            "role": "FAMILY",
            "fullName": "Other User",
            "preferredLanguage": "en",
            "acceptedPrivacyConsent": True,
        },
    )

    now = datetime(2026, 12, 16, 12, 0, tzinfo=UTC)
    async with session_factory() as session:
        med = Medication(
            id=uuid4(),
            elder_id=elder_id,
            name="ConfidentialSecretDrugName",
            dosage="50",
            dosage_unit="mg",
            start_date=date(2026, 12, 15),
            status="ACTIVE",
            created_by_user_id=elder_uid,
        )
        sched = MedicationSchedule(
            id=uuid4(),
            medication_id=med.id,
            elder_id=elder_id,
            schedule_type="DAILY",
            scheduled_time=time(8, 0),
            recurrence_config={"times": ["08:00"], "weekdays": [], "interval_days": 1},
            timezone="UTC",
            start_date=date(2026, 12, 15),
            is_active=True,
            created_by_user_id=elder_uid,
        )
        # Pre-existing user-skipped dose for Dec 15 08:00 must NOT be overwritten with MISSED
        skipped = MedicationLog(
            id=uuid4(),
            elder_id=elder_id,
            medication_id=med.id,
            schedule_id=sched.id,
            scheduled_for=datetime(2026, 12, 15, 8, 0, tzinfo=UTC),
            recorded_at=datetime(2026, 12, 15, 8, 10, tzinfo=UTC),
            status="SKIPPED",
            recorded_by_user_id=elder_uid,
        )
        session.add(med)
        await session.flush()
        session.add(sched)
        await session.flush()
        session.add(skipped)
        await session.commit()

        # First sync at 12:00Z detects Dec 16 08:00Z missed + schedules Dec 17 08:00Z
        first = await sync_elder_reminders_and_missed(
            session, elder_id, now=now, lookahead_hours=24, missed_grace_minutes=60
        )
        assert first.missed_logs_recorded == 1
        assert first.reminders_created == 2
        assert first.reminders_dispatched == 1

        # Second sync is completely idempotent
        second = await sync_elder_reminders_and_missed(
            session, elder_id, now=now, lookahead_hours=24, missed_grace_minutes=60
        )
        assert second.missed_logs_recorded == 0
        assert second.reminders_created == 0

        # Medication stays untouched; SKIPPED stays intact; MISSED has null user
        med_after = await session.get(Medication, med.id)
        assert med_after is not None and med_after.status == "ACTIVE" and med_after.dosage == "50"
        logs = list(
            await session.scalars(select(MedicationLog).where(MedicationLog.elder_id == elder_id))
        )
        assert len(logs) == 2
        missed = next(item for item in logs if item.status == "MISSED")
        assert missed.recorded_by_user_id is None
        assert missed.notes == NEUTRAL_MISSED_BODY

        # Neutral notifications contain zero medication name or dosage
        notifs = list(
            await session.scalars(
                select(Notification).where(Notification.recipient_user_id == elder_uid)
            )
        )
        assert len(notifs) == 1
        assert "ConfidentialSecretDrugName" not in notifs[0].body
        assert "50" not in notifs[0].body
        assert notifs[0].body in (NEUTRAL_REMINDER_BODY, NEUTRAL_MISSED_BODY)

    # Notification visibility & read state scoped strictly to recipient
    elder_headers = _auth_headers(elder_uid, "elder.rem@example.com")
    other_headers = _auth_headers(other_uid, "other.user@example.com")

    unread_res = await client.get("/api/v1/notifications/unread-count", headers=elder_headers)
    assert unread_res.json()["data"]["unreadCount"] == 1

    notif_list = await client.get("/api/v1/notifications", headers=elder_headers)
    notif_id = notif_list.json()["data"]["items"][0]["id"]

    # Other user cannot mark elder's notification as read
    assert (
        await client.post(f"/api/v1/notifications/{notif_id}/read", headers=other_headers)
    ).status_code == 404

    read_res = await client.post(f"/api/v1/notifications/{notif_id}/read", headers=elder_headers)
    assert read_res.status_code == 200
    assert read_res.json()["data"]["readAt"] is not None

    unread_after = await client.get("/api/v1/notifications/unread-count", headers=elder_headers)
    assert unread_after.json()["data"]["unreadCount"] == 0


async def test_reminder_cancellation_on_pause_and_bounded_retries(
    rem_app: tuple[httpx.AsyncClient, async_sessionmaker[AsyncSession]],
) -> None:
    client, session_factory = rem_app
    elder_uid = uuid4()
    res_a = await client.post(
        "/api/v1/auth/onboarding",
        headers=_auth_headers(elder_uid, "retry@example.com"),
        json={
            "role": "ELDER",
            "fullName": "Retry Elder",
            "preferredLanguage": "en",
            "acceptedPrivacyConsent": True,
            "elderProfile": {"fullName": "Retry Elder", "preferredLanguage": "en"},
        },
    )
    elder_id = UUID(res_a.json()["data"]["elderProfile"]["id"])
    headers = _auth_headers(elder_uid, "retry@example.com")

    async with session_factory() as session:
        med = Medication(
            id=uuid4(),
            elder_id=elder_id,
            name="Vitamin D",
            dosage="1000 IU",
            start_date=date(2026, 12, 16),
            status="ACTIVE",
            created_by_user_id=elder_uid,
        )
        sched = MedicationSchedule(
            id=uuid4(),
            medication_id=med.id,
            elder_id=elder_id,
            schedule_type="DAILY",
            scheduled_time=time(18, 0),
            recurrence_config={"times": ["18:00"], "weekdays": [], "interval_days": 1},
            timezone="UTC",
            start_date=date(2026, 12, 16),
            is_active=True,
            created_by_user_id=elder_uid,
        )
        session.add_all([med, sched])
        await session.commit()
        med_id = med.id

        # Create future reminder at 18:00, then advance past 18:00 and simulate 3 failures -> FAILED
        await sync_elder_reminders_and_missed(
            session,
            elder_id,
            now=datetime(2026, 12, 16, 12, 0, tzinfo=UTC),
            lookahead_hours=12,
        )
        for attempt_hour in (18, 19, 20):
            await sync_elder_reminders_and_missed(
                session,
                elder_id,
                now=datetime(2026, 12, 16, attempt_hour, 5, tzinfo=UTC),
                lookahead_hours=1,
                simulate_delivery_failure=True,
            )

        rems = list(await session.scalars(select(Reminder).where(Reminder.elder_id == elder_id)))
        med_rem = next(r for r in rems if r.reminder_type == "MEDICATION")
        assert med_rem.attempts == 3
        assert med_rem.status == "FAILED"

        # Add fresh pending reminder for Dec 17, then pause medication via API
        await sync_elder_reminders_and_missed(
            session,
            elder_id,
            now=datetime(2026, 12, 16, 21, 0, tzinfo=UTC),
            lookahead_hours=24,
        )

    pause_res = await client.post(
        f"/api/v1/elders/{elder_id}/medications/{med_id}/pause", headers=headers
    )
    assert pause_res.status_code == 200

    rem_res = await client.get(
        f"/api/v1/elders/{elder_id}/reminders?status=PENDING", headers=headers
    )
    assert rem_res.status_code == 200
    assert rem_res.json()["data"]["total"] == 0
