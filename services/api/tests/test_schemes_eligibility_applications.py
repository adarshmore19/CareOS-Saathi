"""Tests for Module B schemes, Module C eligibility, Module D applications, and Admin."""

from collections.abc import AsyncIterator
from datetime import UTC, date, datetime, timedelta
from uuid import UUID, uuid4

import httpx
import jwt
import pytest
from app.core.config import Settings
from app.core.rate_limit import RateLimiter
from app.main import create_app
from app.models import Base, ElderProfile, NotificationPreference, Profile, UserRole
from app.services.eligibility_service import evaluate_scheme_rules
from app.services.verified_schemes_catalog import VERIFIED_SCHEMES_CATALOG
from scripts.seed_demo import seed_verified_schemes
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


def test_eligibility_engine_boundary_missing_and_contradictions() -> None:
    """Verify deterministic outcomes across boundary conditions, missing fields, and conflicts."""
    shravanbal = next(s for s in VERIFIED_SCHEMES_CATALOG if "shravanbal" in s["slug"])
    rules = shravanbal["eligibility_rules"]
    req_docs = shravanbal["required_document_categories"]

    # Boundary 64 -> INELIGIBLE
    under_age = evaluate_scheme_rules(
        rules=rules,
        required_documents=req_docs,
        raw_inputs={"age": 64, "state_code": "MH", "annual_income_inr": 15000},
        uploaded_document_categories=set(req_docs),
    )
    assert under_age.result_status == "INELIGIBLE"
    assert len(under_age.unmet_rules) >= 1

    # Boundary 65 + all docs + all rules met -> ELIGIBLE
    eligible_exact = evaluate_scheme_rules(
        rules=rules,
        required_documents=req_docs,
        raw_inputs={
            "age": 65,
            "state_code": "MH",
            "annual_income_inr": 21000,
            "has_other_pension": False,
        },
        uploaded_document_categories=set(req_docs),
    )
    assert eligible_exact.result_status == "ELIGIBLE"
    assert len(eligible_exact.rule_sources) >= 1

    # Missing required document -> POTENTIALLY_ELIGIBLE with missing_documents populated
    missing_doc = evaluate_scheme_rules(
        rules=rules,
        required_documents=req_docs,
        raw_inputs={
            "age": 68,
            "state_code": "MH",
            "bpl_status": True,
            "has_other_pension": False,
        },
        uploaded_document_categories={"AADHAAR"},
    )
    assert missing_doc.result_status == "POTENTIALLY_ELIGIBLE"
    assert "INCOME_CERTIFICATE" in missing_doc.missing_documents

    # Missing mandatory inputs -> INSUFFICIENT_INFO
    insufficient = evaluate_scheme_rules(
        rules=rules,
        required_documents=req_docs,
        raw_inputs={"age": 70, "state_code": "MH"},
        uploaded_document_categories=set(req_docs),
    )
    assert insufficient.result_status == "INSUFFICIENT_INFO"
    assert "bpl_status" in insufficient.missing_inputs

    # Contradiction: BPL=True AND income > 5,00,000, plus DOB age mismatch
    contradictory = evaluate_scheme_rules(
        rules=rules,
        required_documents=req_docs,
        raw_inputs={
            "age": 70,
            "state_code": "MH",
            "bpl_status": True,
            "annual_income_inr": 900000,
            "has_other_pension": False,
        },
        elder_dob=date(1975, 1, 1),
        uploaded_document_categories=set(req_docs),
    )
    assert contradictory.result_status == "INSUFFICIENT_INFO"
    assert len(contradictory.contradictions) == 2


@pytest.fixture
async def schemes_app() -> AsyncIterator[
    tuple[httpx.AsyncClient, async_sessionmaker[AsyncSession], UUID, UUID, UUID, UUID]
]:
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

    elder_user = uuid4()
    admin_user = uuid4()
    outsider_user = uuid4()
    elder_id = uuid4()

    async with session_factory() as session:
        session.add_all(
            [
                Profile(
                    id=elder_user,
                    full_name="Elder Member",
                    email="elder-scheme@example.com",
                    preferred_language="en",
                    onboarding_completed=True,
                ),
                Profile(
                    id=admin_user,
                    full_name="Admin Gov",
                    email="admin@example.com",
                    preferred_language="en",
                    onboarding_completed=True,
                ),
                Profile(
                    id=outsider_user,
                    full_name="Outsider",
                    email="outsider-scheme@example.com",
                    preferred_language="en",
                    onboarding_completed=True,
                ),
            ]
        )
        await session.flush()
        session.add_all(
            [
                UserRole(user_id=elder_user, role="ELDER"),
                UserRole(user_id=admin_user, role="ADMIN"),
                UserRole(user_id=outsider_user, role="FAMILY"),
                ElderProfile(
                    id=elder_id,
                    user_id=elder_user,
                    created_by_user_id=elder_user,
                    full_name="Elder Member",
                    date_of_birth=date(1950, 1, 1),
                    preferred_language="en",
                ),
                NotificationPreference(user_id=elder_user, application_updates=True),
            ]
        )
        await seed_verified_schemes(session)
        await session.commit()

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as async_client:
        yield async_client, session_factory, elder_id, elder_user, admin_user, outsider_user

    await engine.dispose()


async def test_schemes_applications_and_admin_authorization(
    schemes_app: tuple[httpx.AsyncClient, async_sessionmaker[AsyncSession], UUID, UUID, UUID, UUID],
) -> None:
    client, _sf, elder_id, elder_user, admin_user, outsider_user = schemes_app
    elder_headers = _auth_headers(elder_user, "elder-scheme@example.com")
    admin_headers = _auth_headers(admin_user, "admin@example.com")
    outsider_headers = _auth_headers(outsider_user, "outsider-scheme@example.com")

    # Non-admin blocked from admin endpoints (403)
    forbidden = await client.get("/api/v1/admin/overview", headers=elder_headers)
    assert forbidden.status_code == 403

    # Onboarding refuses self-assigning ADMIN
    self_escalate = await client.post(
        "/api/v1/auth/onboarding",
        headers=outsider_headers,
        json={"role": "ADMIN", "fullName": "Hacker", "consentAccepted": True},
    )
    assert self_escalate.status_code == 422

    # Admin overview + create scheme works
    ov_resp = await client.get("/api/v1/admin/overview", headers=admin_headers)
    assert ov_resp.status_code == 200
    assert ov_resp.json()["data"]["verifiedSchemes"] == len(VERIFIED_SCHEMES_CATALOG)

    # Browse, save, compare schemes
    list_resp = await client.get("/api/v1/schemes", headers=elder_headers)
    assert list_resp.status_code == 200
    schemes = list_resp.json()["data"]
    assert len(schemes) >= 2
    s1, s2 = schemes[0]["id"], schemes[1]["id"]

    save_resp = await client.post(
        f"/api/v1/schemes/{s1}/save",
        headers=elder_headers,
        json={"elderId": str(elder_id)},
    )
    assert save_resp.status_code == 201

    cmp_resp = await client.get(
        "/api/v1/schemes/compare",
        headers=elder_headers,
        params=[("ids", s1), ("ids", s2)],
    )
    assert cmp_resp.status_code == 200
    assert len(cmp_resp.json()["data"]["schemes"]) == 2

    # Evaluate eligibility & create guided application
    eval_resp = await client.post(
        f"/api/v1/elders/{elder_id}/schemes/{s1}/evaluate",
        headers=elder_headers,
        json={"stateCode": "MH", "bplStatus": True, "hasOtherPension": False},
    )
    assert eval_resp.status_code == 201
    eval_id = eval_resp.json()["data"]["id"]

    app_resp = await client.post(
        f"/api/v1/elders/{elder_id}/applications",
        headers=elder_headers,
        json={"schemeId": s1, "eligibilityEvaluationId": eval_id},
    )
    assert app_resp.status_code == 201
    app_id = app_resp.json()["data"]["id"]
    assert app_resp.json()["data"]["status"] == "DRAFT"

    # Valid transition DRAFT -> SUBMITTED creates neutral notification
    sub_resp = await client.patch(
        f"/api/v1/elders/{elder_id}/applications/{app_id}",
        headers=elder_headers,
        json={"status": "SUBMITTED", "externalReferenceNumber": "MH-APP-99"},
    )
    assert sub_resp.status_code == 200
    assert sub_resp.json()["data"]["status"] == "SUBMITTED"
    assert len(sub_resp.json()["data"]["history"]) == 2

    # Invalid transition SUBMITTED -> DRAFT must fail cleanly
    invalid_tx = await client.patch(
        f"/api/v1/elders/{elder_id}/applications/{app_id}",
        headers=elder_headers,
        json={"status": "DRAFT"},
    )
    assert invalid_tx.status_code == 422

    # Cross-elder outsider blocked
    outsider_app = await client.get(
        f"/api/v1/elders/{elder_id}/applications",
        headers=outsider_headers,
    )
    assert outsider_app.status_code == 403

    # Notification delivered cleanly
    notif_resp = await client.get("/api/v1/notifications", headers=elder_headers)
    assert notif_resp.status_code == 200
    assert notif_resp.json()["data"]["total"] >= 1
