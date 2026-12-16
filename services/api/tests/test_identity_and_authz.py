"""Integration and security tests for onboarding, roles, invitations, consent, and audit logs."""

from collections.abc import AsyncIterator
from datetime import UTC, datetime, timedelta
from uuid import UUID, uuid4

import httpx
import jwt
import pytest
from app.core.config import Settings
from app.core.rate_limit import RateLimiter
from app.main import create_app
from app.models import AuditLog, Base, Invitation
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
async def db_app() -> AsyncIterator[tuple[httpx.AsyncClient, async_sessionmaker[AsyncSession]]]:
    """Spin up FastAPI app backed by an isolated in-memory SQLite async DB with FK checks."""
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")

    @event.listens_for(engine.sync_engine, "connect")
    def _enable_sqlite_fks(dbapi_connection: object, _record: object) -> None:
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


async def test_elder_onboarding_prevents_duplicates_and_creates_consent_and_audit(
    db_app: tuple[httpx.AsyncClient, async_sessionmaker[AsyncSession]],
) -> None:
    """Elder onboarding creates profile, ELDER role, elder_profile, consent, and audit log."""
    client, session_factory = db_app
    elder_uid = uuid4()
    headers = _auth_headers(elder_uid, "asha.deshmukh@example.com")

    res = await client.post(
        "/api/v1/auth/onboarding",
        headers=headers,
        json={
            "role": "ELDER",
            "fullName": "Asha Deshmukh",
            "preferredLanguage": "mr",
            "acceptedPrivacyConsent": True,
        },
    )
    assert res.status_code == 201
    data = res.json()["data"]
    assert data["profile"]["roles"] == ["ELDER"]
    assert data["profile"]["preferredLanguage"] == "mr"
    assert data["elderProfile"]["userId"] == str(elder_uid)
    assert data["consentRecorded"] is True

    # Duplicate onboarding must be rejected cleanly
    dup = await client.post(
        "/api/v1/auth/onboarding",
        headers=headers,
        json={
            "role": "ELDER",
            "fullName": "Asha Deshmukh",
            "preferredLanguage": "mr",
            "acceptedPrivacyConsent": True,
        },
    )
    assert dup.status_code == 409

    async with session_factory() as session:
        logs = (await session.scalars(select(AuditLog))).all()
        assert any(log.action == "USER_ONBOARDED" for log in logs)


async def test_privilege_escalation_and_unauthorized_role_assignment_blocked(
    db_app: tuple[httpx.AsyncClient, async_sessionmaker[AsyncSession]],
) -> None:
    """Users cannot assign ADMIN roles or bypass caretaker restrictions."""
    client, _ = db_app
    user_id = uuid4()
    headers = _auth_headers(user_id, "caretaker@example.com")

    # Attempting ADMIN role fails schema validation
    admin_attempt = await client.post(
        "/api/v1/auth/onboarding",
        headers=headers,
        json={
            "role": "ADMIN",
            "fullName": "Bad Actor",
            "preferredLanguage": "en",
            "acceptedPrivacyConsent": True,
        },
    )
    assert admin_attempt.status_code == 422

    # Caretaker cannot create an elder profile during onboarding
    caretaker_elder_attempt = await client.post(
        "/api/v1/auth/onboarding",
        headers=headers,
        json={
            "role": "CARETAKER",
            "fullName": "Rohan Caretaker",
            "preferredLanguage": "en",
            "acceptedPrivacyConsent": True,
            "elderProfile": {"fullName": "Target Elder"},
        },
    )
    assert caretaker_elder_attempt.status_code == 403

    # Proper caretaker onboarding succeeds with zero elder access
    ok = await client.post(
        "/api/v1/auth/onboarding",
        headers=headers,
        json={
            "role": "CARETAKER",
            "fullName": "Rohan Caretaker",
            "preferredLanguage": "en",
            "acceptedPrivacyConsent": True,
        },
    )
    assert ok.status_code == 201
    assert ok.json()["data"]["elderProfile"] is None

    # Caretaker cannot arbitrarily create elder profiles via POST /elders
    forbidden_create = await client.post(
        "/api/v1/elders",
        headers=headers,
        json={"fullName": "Arbitrary Elder"},
    )
    assert forbidden_create.status_code == 403


async def test_cross_user_isolation_invitations_and_revocation(
    db_app: tuple[httpx.AsyncClient, async_sessionmaker[AsyncSession]],
) -> None:
    """End-to-end test for cross-elder isolation, single-use invites, expiry, and revocation."""
    client, session_factory = db_app

    elder_uid = uuid4()
    elder_headers = _auth_headers(elder_uid, "mohan.elder@example.com")
    family_uid = uuid4()
    family_headers = _auth_headers(family_uid, "priya.family@example.com")
    caretaker_uid = uuid4()
    caretaker_headers = _auth_headers(caretaker_uid, "kiran.caretaker@example.com")
    stranger_uid = uuid4()
    stranger_headers = _auth_headers(stranger_uid, "stranger@example.com")

    # Onboard all four accounts
    res = await client.post(
        "/api/v1/auth/onboarding",
        headers=elder_headers,
        json={
            "role": "ELDER",
            "fullName": "Mohan Rao",
            "preferredLanguage": "hi",
            "acceptedPrivacyConsent": True,
        },
    )
    assert res.status_code == 201
    elder_id = res.json()["data"]["elderProfile"]["id"]

    for hdrs, role, name in (
        (family_headers, "FAMILY", "Priya Rao"),
        (caretaker_headers, "CARETAKER", "Kiran Patil"),
        (stranger_headers, "FAMILY", "Stranger User"),
    ):
        r = await client.post(
            "/api/v1/auth/onboarding",
            headers=hdrs,
            json={
                "role": role,
                "fullName": name,
                "preferredLanguage": "en",
                "acceptedPrivacyConsent": True,
            },
        )
        assert r.status_code == 201

    # Stranger cannot view or edit Mohan's profile
    stranger_get = await client.get(f"/api/v1/elders/{elder_id}", headers=stranger_headers)
    assert stranger_get.status_code == 403
    assert (
        await client.patch(
            f"/api/v1/elders/{elder_id}",
            headers=stranger_headers,
            json={"fullName": "Hacked"},
        )
    ).status_code == 403

    # Mohan invites Priya as VIEW_ONLY family member
    invite_family_res = await client.post(
        f"/api/v1/elders/{elder_id}/invitations",
        headers=elder_headers,
        json={
            "inviteeEmail": "priya.family@example.com",
            "intendedRole": "FAMILY",
            "relationship": "daughter",
            "permissionLevel": "VIEW_ONLY",
        },
    )
    assert invite_family_res.status_code == 201
    family_token = invite_family_res.json()["data"]["devPreviewToken"]
    assert family_token

    # Verify raw token is NOT stored in DB
    async with session_factory() as session:
        stored_inv = (await session.scalars(select(Invitation))).first()
        assert stored_inv is not None
        assert stored_inv.token_hash != family_token
        assert len(stored_inv.token_hash) == 64

    # Stranger with different email cannot accept Priya's token
    wrong_email_accept = await client.post(
        "/api/v1/invitations/accept",
        headers=stranger_headers,
        json={"token": family_token},
    )
    assert wrong_email_accept.status_code == 403

    # Priya accepts invitation
    accept_res = await client.post(
        "/api/v1/invitations/accept",
        headers=family_headers,
        json={"token": family_token},
    )
    assert accept_res.status_code == 200

    # Single-use: second accept fails
    replay_res = await client.post(
        "/api/v1/invitations/accept",
        headers=family_headers,
        json={"token": family_token},
    )
    assert replay_res.status_code == 400
    assert replay_res.json()["error"]["code"] == "INVITATION_ALREADY_USED"

    # Priya can view Mohan's profile, but VIEW_ONLY cannot edit or invite others
    priya_get = await client.get(f"/api/v1/elders/{elder_id}", headers=family_headers)
    assert priya_get.status_code == 200
    assert (
        await client.patch(
            f"/api/v1/elders/{elder_id}",
            headers=family_headers,
            json={"fullName": "Changed"},
        )
    ).status_code == 403
    assert (
        await client.post(
            f"/api/v1/elders/{elder_id}/invitations",
            headers=family_headers,
            json={
                "inviteeEmail": "other@example.com",
                "intendedRole": "CARETAKER",
                "permissionLevel": "VIEW_ONLY",
            },
        )
    ).status_code == 403

    # Mohan invites Kiran as CARE_ASSISTANT caretaker
    invite_ct_res = await client.post(
        f"/api/v1/elders/{elder_id}/invitations",
        headers=elder_headers,
        json={
            "inviteeEmail": "kiran.caretaker@example.com",
            "intendedRole": "CARETAKER",
            "permissionLevel": "CARE_ASSISTANT",
        },
    )
    assert invite_ct_res.status_code == 201
    ct_token = invite_ct_res.json()["data"]["devPreviewToken"]

    assert (
        await client.post(
            "/api/v1/invitations/accept",
            headers=caretaker_headers,
            json={"token": ct_token},
        )
    ).status_code == 200
    assert (
        await client.get(f"/api/v1/elders/{elder_id}", headers=caretaker_headers)
    ).status_code == 200

    # Mohan revokes Kiran's assignment -> immediate loss of access
    rels = (
        await client.get(f"/api/v1/elders/{elder_id}/relationships", headers=elder_headers)
    ).json()["data"]
    assignment_id = rels["caretakerAssignments"][0]["id"]
    membership_id = rels["familyMemberships"][0]["id"]

    revoke_ct = await client.post(
        f"/api/v1/elders/{elder_id}/caretaker-assignments/{assignment_id}/revoke",
        headers=elder_headers,
    )
    assert revoke_ct.status_code == 200
    assert revoke_ct.json()["data"]["status"] == "REVOKED"
    assert (
        await client.get(f"/api/v1/elders/{elder_id}", headers=caretaker_headers)
    ).status_code == 403

    # Mohan revokes Priya's membership -> immediate loss of access
    revoke_fam = await client.post(
        f"/api/v1/elders/{elder_id}/family-memberships/{membership_id}/revoke",
        headers=elder_headers,
    )
    assert revoke_fam.status_code == 200
    assert revoke_fam.json()["data"]["status"] == "REVOKED"
    assert (
        await client.get(f"/api/v1/elders/{elder_id}", headers=family_headers)
    ).status_code == 403


async def test_expired_and_revoked_invitations_and_consent_revocation(
    db_app: tuple[httpx.AsyncClient, async_sessionmaker[AsyncSession]],
) -> None:
    """Expired/revoked invitations are rejected and consent revocation is audited."""
    client, session_factory = db_app
    elder_uid = uuid4()
    elder_headers = _auth_headers(elder_uid, "sita@example.com")
    invitee_uid = uuid4()
    invitee_headers = _auth_headers(invitee_uid, "amit@example.com")

    elder_res = await client.post(
        "/api/v1/auth/onboarding",
        headers=elder_headers,
        json={
            "role": "ELDER",
            "fullName": "Sita Kulkarni",
            "preferredLanguage": "mr",
            "acceptedPrivacyConsent": True,
        },
    )
    elder_id = elder_res.json()["data"]["elderProfile"]["id"]
    await client.post(
        "/api/v1/auth/onboarding",
        headers=invitee_headers,
        json={
            "role": "FAMILY",
            "fullName": "Amit Kulkarni",
            "preferredLanguage": "mr",
            "acceptedPrivacyConsent": True,
        },
    )

    # Create and revoke invitation
    inv_res = await client.post(
        f"/api/v1/elders/{elder_id}/invitations",
        headers=elder_headers,
        json={
            "inviteeEmail": "amit@example.com",
            "intendedRole": "FAMILY",
            "relationship": "son",
            "permissionLevel": "CARE_MANAGER",
        },
    )
    inv_id = inv_res.json()["data"]["id"]
    inv_token = inv_res.json()["data"]["devPreviewToken"]

    assert (
        await client.post(f"/api/v1/invitations/{inv_id}/revoke", headers=elder_headers)
    ).status_code == 200
    revoked_accept = await client.post(
        "/api/v1/invitations/accept",
        headers=invitee_headers,
        json={"token": inv_token},
    )
    assert revoked_accept.status_code == 400
    assert revoked_accept.json()["error"]["code"] == "INVITATION_REVOKED"

    # Create second invitation and force expiry in DB
    inv2_res = await client.post(
        f"/api/v1/elders/{elder_id}/invitations",
        headers=elder_headers,
        json={
            "inviteeEmail": "amit@example.com",
            "intendedRole": "FAMILY",
            "relationship": "son",
            "permissionLevel": "CARE_MANAGER",
        },
    )
    inv2_id = UUID(inv2_res.json()["data"]["id"])
    inv2_token = inv2_res.json()["data"]["devPreviewToken"]

    async with session_factory() as session:
        row = await session.get(Invitation, inv2_id)
        assert row is not None
        row.expires_at = datetime.now(UTC) - timedelta(hours=1)
        await session.commit()

    expired_accept = await client.post(
        "/api/v1/invitations/accept",
        headers=invitee_headers,
        json={"token": inv2_token},
    )
    assert expired_accept.status_code == 400
    assert expired_accept.json()["error"]["code"] == "INVITATION_EXPIRED"

    # Consent revocation
    consents = (
        await client.get(f"/api/v1/elders/{elder_id}/consents", headers=elder_headers)
    ).json()["data"]
    assert len(consents) >= 1
    consent_id = consents[0]["id"]
    revoked_consent = await client.post(
        f"/api/v1/elders/{elder_id}/consents/{consent_id}/revoke",
        headers=elder_headers,
    )
    assert revoked_consent.status_code == 200
    assert revoked_consent.json()["data"]["status"] == "REVOKED"
    assert revoked_consent.json()["data"]["revokedAt"] is not None


async def test_future_dob_update_rejected_and_last_guardian_protected(
    db_app: tuple[httpx.AsyncClient, async_sessionmaker[AsyncSession]],
) -> None:
    """Future DOB on PATCH is rejected and sole guardian of loginless elder cannot self-orphan."""
    client, _ = db_app
    guardian_uid = uuid4()
    guardian_headers = _auth_headers(guardian_uid, "guardian@example.com")

    onboard = await client.post(
        "/api/v1/auth/onboarding",
        headers=guardian_headers,
        json={
            "role": "FAMILY",
            "fullName": "Neha Joshi",
            "preferredLanguage": "en",
            "acceptedPrivacyConsent": True,
            "elderProfile": {"fullName": "Vasant Joshi", "relationship": "daughter"},
        },
    )
    assert onboard.status_code == 201
    elder_id = onboard.json()["data"]["elderProfile"]["id"]

    # Future DOB rejected on PATCH /elders/{id}
    future_dob = await client.patch(
        f"/api/v1/elders/{elder_id}",
        headers=guardian_headers,
        json={"dateOfBirth": "2099-01-01"},
    )
    assert future_dob.status_code == 422

    # Sole FULL_GUARDIAN cannot revoke themselves on an elder with user_id=None
    rels = (
        await client.get(f"/api/v1/elders/{elder_id}/relationships", headers=guardian_headers)
    ).json()["data"]
    sole_membership_id = rels["familyMemberships"][0]["id"]
    orphan_attempt = await client.post(
        f"/api/v1/elders/{elder_id}/family-memberships/{sole_membership_id}/revoke",
        headers=guardian_headers,
    )
    assert orphan_attempt.status_code == 409
