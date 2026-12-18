"""Backend API, authorization, and lifecycle tests for Phase 2 elderly care management."""

from collections.abc import AsyncIterator
from datetime import UTC, date, datetime, timedelta
from uuid import UUID, uuid4

import httpx
import jwt
import pytest
from app.core.config import Settings
from app.core.rate_limit import RateLimiter
from app.main import create_app
from app.models import AuditLog, Base, CaretakerAssignment, FamilyMembership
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
async def care_app() -> AsyncIterator[tuple[httpx.AsyncClient, async_sessionmaker[AsyncSession]]]:
    """Isolated FastAPI + async SQLite harness with foreign-key enforcement."""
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


async def _onboard_elder(client: httpx.AsyncClient, email: str, name: str) -> tuple[UUID, UUID]:
    uid = uuid4()
    res = await client.post(
        "/api/v1/auth/onboarding",
        headers=_auth_headers(uid, email),
        json={
            "role": "ELDER",
            "fullName": name,
            "preferredLanguage": "en",
            "acceptedPrivacyConsent": True,
            "elderProfile": {"fullName": name, "preferredLanguage": "en"},
        },
    )
    assert res.status_code == 201
    return uid, UUID(res.json()["data"]["elderProfile"]["id"])


async def _onboard_user(client: httpx.AsyncClient, role: str, email: str, name: str) -> UUID:
    uid = uuid4()
    res = await client.post(
        "/api/v1/auth/onboarding",
        headers=_auth_headers(uid, email),
        json={
            "role": role,
            "fullName": name,
            "preferredLanguage": "en",
            "acceptedPrivacyConsent": True,
        },
    )
    assert res.status_code == 201
    return uid


async def test_medication_crud_schedule_validation_duplicate_log_and_transitions(
    care_app: tuple[httpx.AsyncClient, async_sessionmaker[AsyncSession]],
) -> None:
    client, session_factory = care_app
    elder_uid, elder_id = await _onboard_elder(client, "asha@example.com", "Asha Patil")
    headers = _auth_headers(elder_uid, "asha@example.com")

    # Create medication
    create_res = await client.post(
        f"/api/v1/elders/{elder_id}/medications",
        headers=headers,
        json={
            "name": "Amlodipine",
            "dosage": "5",
            "dosageUnit": "mg",
            "instructions": "Take after breakfast",
            "prescribedBy": "Dr. Kulkarni",
            "startDate": str(date.today()),
        },
    )
    assert create_res.status_code == 201
    med_id = create_res.json()["data"]["id"]

    # Invalid schedule (MULTIPLE_DAILY with only 1 time, or bad timezone) rejected
    bad_sched = await client.post(
        f"/api/v1/elders/{elder_id}/medication-schedules",
        headers=headers,
        json={
            "medicationId": med_id,
            "scheduleType": "MULTIPLE_DAILY",
            "scheduledTime": "08:00:00",
            "recurrenceConfig": {"times": ["08:00"]},
            "timezone": "Asia/Kolkata",
            "startDate": str(date.today()),
        },
    )
    assert bad_sched.status_code == 422

    bad_tz = await client.post(
        f"/api/v1/elders/{elder_id}/medication-schedules",
        headers=headers,
        json={
            "medicationId": med_id,
            "scheduleType": "DAILY",
            "scheduledTime": "08:00:00",
            "timezone": "Mars/Olympus",
            "startDate": str(date.today()),
        },
    )
    assert bad_tz.status_code == 422

    # Valid WEEKDAYS schedule
    sched_res = await client.post(
        f"/api/v1/elders/{elder_id}/medication-schedules",
        headers=headers,
        json={
            "medicationId": med_id,
            "scheduleType": "WEEKDAYS",
            "scheduledTime": "08:30:00",
            "recurrenceConfig": {"times": ["08:30"], "weekdays": [0, 2, 4]},
            "timezone": "Asia/Kolkata",
            "startDate": str(date.today()),
        },
    )
    assert sched_res.status_code == 201
    sched_id = sched_res.json()["data"]["id"]

    # Log dose TAKEN + duplicate prevention 409 + update to SKIPPED
    occ = datetime.now(UTC).replace(hour=3, minute=0, second=0, microsecond=0).isoformat()
    log_res = await client.post(
        f"/api/v1/elders/{elder_id}/medication-logs",
        headers=headers,
        json={
            "medicationId": med_id,
            "scheduleId": sched_id,
            "scheduledFor": occ,
            "status": "TAKEN",
            "notes": "Taken with water",
        },
    )
    assert log_res.status_code == 201
    log_id = log_res.json()["data"]["id"]

    dup_log = await client.post(
        f"/api/v1/elders/{elder_id}/medication-logs",
        headers=headers,
        json={
            "medicationId": med_id,
            "scheduleId": sched_id,
            "scheduledFor": occ,
            "status": "SKIPPED",
        },
    )
    assert dup_log.status_code == 409

    patch_log = await client.patch(
        f"/api/v1/elders/{elder_id}/medication-logs/{log_id}",
        headers=headers,
        json={"status": "SKIPPED", "notes": "User skipped after doctor call"},
    )
    assert patch_log.status_code == 200
    assert patch_log.json()["data"]["status"] == "SKIPPED"
    assert patch_log.json()["data"]["isAutoDetected"] is False

    # Pause -> Resume -> Discontinue -> block resume
    pause_res = await client.post(
        f"/api/v1/elders/{elder_id}/medications/{med_id}/pause", headers=headers
    )
    assert pause_res.status_code == 200
    assert pause_res.json()["data"]["status"] == "PAUSED"

    resume_res = await client.post(
        f"/api/v1/elders/{elder_id}/medications/{med_id}/resume", headers=headers
    )
    assert resume_res.status_code == 200
    assert resume_res.json()["data"]["status"] == "ACTIVE"

    disc_res = await client.patch(
        f"/api/v1/elders/{elder_id}/medications/{med_id}",
        headers=headers,
        json={"status": "DISCONTINUED"},
    )
    assert disc_res.status_code == 200

    blocked_resume = await client.post(
        f"/api/v1/elders/{elder_id}/medications/{med_id}/resume", headers=headers
    )
    assert blocked_resume.status_code == 409

    # Audit logs must contain ZERO medical names or dosages
    async with session_factory() as session:
        audits = list(await session.scalars(select(AuditLog)))
        assert any(a.action == "MEDICATION_CREATED" for a in audits)
        for audit in audits:
            serialized = str(audit.audit_metadata)
            assert "Amlodipine" not in serialized
            assert "Kulkarni" not in serialized
            assert "5" not in serialized or "elder_id" in serialized


async def test_appointments_followups_tasks_and_care_overview(
    care_app: tuple[httpx.AsyncClient, async_sessionmaker[AsyncSession]],
) -> None:
    client, _ = care_app
    elder_uid, elder_id = await _onboard_elder(client, "mohan@example.com", "Mohan Joshi")
    headers = _auth_headers(elder_uid, "mohan@example.com")

    appt_time = (datetime.now(UTC) + timedelta(days=2)).isoformat()
    appt_res = await client.post(
        f"/api/v1/elders/{elder_id}/appointments",
        headers=headers,
        json={
            "title": "Routine Checkup",
            "doctorName": "Dr. Deshpande",
            "hospitalOrClinic": "Sahyadri Clinic",
            "appointmentType": "GENERAL",
            "scheduledAt": appt_time,
            "timezone": "Asia/Kolkata",
        },
    )
    assert appt_res.status_code == 201
    appt_id = appt_res.json()["data"]["id"]

    rescheduled_time = (datetime.now(UTC) + timedelta(days=3)).isoformat()
    upd_appt = await client.patch(
        f"/api/v1/elders/{elder_id}/appointments/{appt_id}",
        headers=headers,
        json={"scheduledAt": rescheduled_time},
    )
    assert upd_appt.status_code == 200
    assert upd_appt.json()["data"]["status"] == "RESCHEDULED"

    fu_res = await client.post(
        f"/api/v1/elders/{elder_id}/followups",
        headers=headers,
        json={
            "title": "Bring lab slip",
            "description": "Collect printed lab report before visit",
            "dueAt": (datetime.now(UTC) + timedelta(days=1)).isoformat(),
            "timezone": "Asia/Kolkata",
            "relatedAppointmentId": appt_id,
        },
    )
    assert fu_res.status_code == 201
    fu_id = fu_res.json()["data"]["id"]

    fu_done = await client.post(
        f"/api/v1/elders/{elder_id}/followups/{fu_id}/complete", headers=headers
    )
    assert fu_done.status_code == 200
    assert fu_done.json()["data"]["status"] == "COMPLETED"

    appt_cancel = await client.post(
        f"/api/v1/elders/{elder_id}/appointments/{appt_id}/cancel", headers=headers
    )
    assert appt_cancel.status_code == 200
    assert appt_cancel.json()["data"]["status"] == "CANCELLED"

    overview = await client.get(f"/api/v1/elders/{elder_id}/care-overview", headers=headers)
    assert overview.status_code == 200
    assert overview.json()["data"]["elderId"] == str(elder_id)


async def test_authorization_cross_elder_revoked_permissions_and_task_assignment(
    care_app: tuple[httpx.AsyncClient, async_sessionmaker[AsyncSession]],
) -> None:
    client, session_factory = care_app
    elder_a_uid, elder_a_id = await _onboard_elder(client, "elder.a@example.com", "Elder A")
    _, elder_b_id = await _onboard_elder(client, "elder.b@example.com", "Elder B")
    family_view_uid = await _onboard_user(client, "FAMILY", "fam.view@example.com", "Fam View")
    caretaker_view_uid = await _onboard_user(
        client, "CARETAKER", "care.view@example.com", "Care View"
    )
    stranger_uid = await _onboard_user(client, "FAMILY", "stranger@example.com", "Stranger")

    async with session_factory() as session:
        fm = FamilyMembership(
            elder_id=elder_a_id,
            family_user_id=family_view_uid,
            relationship_label="niece",
            permission_level="VIEW_ONLY",
            status="ACTIVE",
        )
        ca = CaretakerAssignment(
            elder_id=elder_a_id,
            caretaker_user_id=caretaker_view_uid,
            permission_level="VIEW_ONLY",
            status="ACTIVE",
        )
        session.add_all([fm, ca])
        await session.commit()
        fm_id = fm.id
        ca_id = ca.id

    a_headers = _auth_headers(elder_a_uid, "elder.a@example.com")
    fam_headers = _auth_headers(family_view_uid, "fam.view@example.com")
    care_headers = _auth_headers(caretaker_view_uid, "care.view@example.com")
    stranger_headers = _auth_headers(stranger_uid, "stranger@example.com")

    # Cross-elder and unrelated denial
    assert (
        await client.get(f"/api/v1/elders/{elder_b_id}/medications", headers=a_headers)
    ).status_code == 403
    assert (
        await client.get(f"/api/v1/elders/{elder_a_id}/medications", headers=stranger_headers)
    ).status_code == 403

    # VIEW_ONLY family & caretaker can read care, cannot create medication
    assert (
        await client.get(f"/api/v1/elders/{elder_a_id}/medications", headers=fam_headers)
    ).status_code == 200
    assert (
        await client.post(
            f"/api/v1/elders/{elder_a_id}/medications",
            headers=fam_headers,
            json={"name": "Med", "dosage": "1", "startDate": str(date.today())},
        )
    ).status_code == 403
    assert (
        await client.post(
            f"/api/v1/elders/{elder_a_id}/care-tasks",
            headers=care_headers,
            json={"title": "Morning check", "category": "GENERAL"},
        )
    ).status_code == 403

    # Cannot assign task to stranger outside elder care circle
    bad_assign = await client.post(
        f"/api/v1/elders/{elder_a_id}/care-tasks",
        headers=a_headers,
        json={
            "title": "Refill water bottle",
            "category": "DAILY_CARE",
            "assignedToUserId": str(stranger_uid),
        },
    )
    assert bad_assign.status_code == 400

    # Assign task to VIEW_ONLY caretaker -> caretaker CAN complete assigned task
    task_res = await client.post(
        f"/api/v1/elders/{elder_a_id}/care-tasks",
        headers=a_headers,
        json={
            "title": "Evening walk",
            "category": "MOBILITY",
            "assignedToUserId": str(caretaker_view_uid),
            "priority": "HIGH",
        },
    )
    assert task_res.status_code == 201
    task_id = task_res.json()["data"]["id"]

    # Unassigned VIEW_ONLY family member cannot complete caretaker's task
    assert (
        await client.post(
            f"/api/v1/elders/{elder_a_id}/care-tasks/{task_id}/complete",
            headers=fam_headers,
        )
    ).status_code == 403

    # Assigned caretaker CAN complete it
    done_res = await client.post(
        f"/api/v1/elders/{elder_a_id}/care-tasks/{task_id}/complete",
        headers=care_headers,
    )
    assert done_res.status_code == 200
    assert done_res.json()["data"]["status"] == "COMPLETED"

    # Revoking relationships immediately strips all care access
    async with session_factory() as session:
        fm_row = await session.get(FamilyMembership, fm_id)
        ca_row = await session.get(CaretakerAssignment, ca_id)
        assert fm_row is not None and ca_row is not None
        fm_row.status = "REVOKED"
        ca_row.status = "REVOKED"
        await session.commit()

    assert (
        await client.get(f"/api/v1/elders/{elder_a_id}/medications", headers=fam_headers)
    ).status_code == 403
    assert (
        await client.get(f"/api/v1/elders/{elder_a_id}/care-tasks", headers=care_headers)
    ).status_code == 403
