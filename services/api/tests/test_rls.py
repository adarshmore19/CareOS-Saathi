"""PostgreSQL Row Level Security (RLS) static policy checks and 7-identity live isolation tests."""

import json
import os
from pathlib import Path
from uuid import uuid4

import asyncpg
import pytest

REPO_ROOT = Path(__file__).resolve().parents[3]
RLS_SQL_PATH = REPO_ROOT / "supabase" / "migrations" / "20261215010000_phase1_rls_policies.sql"


def test_rls_migration_covers_all_phase1_tables_and_prevents_role_escalation() -> None:
    """Verify SQL RLS migration enables/forces RLS and restricts role & audit table writes."""
    assert RLS_SQL_PATH.is_file()
    sql = RLS_SQL_PATH.read_text(encoding="utf-8")

    protected_tables = (
        "public.profiles",
        "public.elder_profiles",
        "public.user_roles",
        "public.family_memberships",
        "public.caretaker_assignments",
        "public.consent_records",
        "public.invitations",
        "public.audit_logs",
    )
    for table in protected_tables:
        assert f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY;" in sql
        assert f"ALTER TABLE {table} FORCE ROW LEVEL SECURITY;" in sql
        assert f"REVOKE ALL ON {table} FROM anon;" in sql

    assert "REVOKE INSERT, UPDATE, DELETE ON public.user_roles FROM authenticated;" in sql
    assert "REVOKE INSERT, UPDATE, DELETE ON public.audit_logs FROM authenticated;" in sql
    assert "SET search_path = public, auth" in sql
    assert "CREATE POLICY user_roles_select_own" in sql


async def test_live_postgres_rls_isolation() -> None:
    """Execute 7-identity multi-user RLS isolation tests against a real PostgreSQL instance."""
    db_url = os.environ.get("TEST_RLS_DATABASE_URL")
    if not db_url:
        pytest.skip("TEST_RLS_DATABASE_URL not set; live PostgreSQL/Supabase not running.")

    conn = await asyncpg.connect(db_url.replace("postgresql+asyncpg://", "postgresql://"))
    ids = {
        "elder_a_user": str(uuid4()),
        "elder_b_user": str(uuid4()),
        "family_a": str(uuid4()),
        "family_b": str(uuid4()),
        "caretaker_a": str(uuid4()),
        "caretaker_b": str(uuid4()),
        "stranger": str(uuid4()),
        "elder_a": str(uuid4()),
        "elder_b": str(uuid4()),
    }

    async def as_user(user_id: str, coro_fn):  # type: ignore[no-untyped-def]
        async with conn.transaction():
            await conn.execute("SET LOCAL ROLE authenticated;")
            await conn.execute(
                "SELECT set_config('request.jwt.claims', $1, true);",
                json.dumps({"sub": user_id, "role": "authenticated"}),
            )
            return await coro_fn()

    try:
        # Seed isolated test fixtures inside postgres owner connection
        for key, email in (
            ("elder_a_user", f"ea-{ids['elder_a_user']}@test.local"),
            ("elder_b_user", f"eb-{ids['elder_b_user']}@test.local"),
            ("family_a", f"fa-{ids['family_a']}@test.local"),
            ("family_b", f"fb-{ids['family_b']}@test.local"),
            ("caretaker_a", f"ca-{ids['caretaker_a']}@test.local"),
            ("caretaker_b", f"cb-{ids['caretaker_b']}@test.local"),
            ("stranger", f"st-{ids['stranger']}@test.local"),
        ):
            await conn.execute(
                "INSERT INTO public.profiles "
                "(id, full_name, email, preferred_language, onboarding_completed) "
                "VALUES ($1::uuid, $2, $3, 'en', true)",
                ids[key],
                key,
                email,
            )

        await conn.execute(
            "INSERT INTO public.elder_profiles "
            "(id, user_id, created_by_user_id, full_name, preferred_language) "
            "VALUES ($1::uuid, $2::uuid, $2::uuid, 'Elder A', 'en'), "
            "($3::uuid, $4::uuid, $4::uuid, 'Elder B', 'en')",
            ids["elder_a"],
            ids["elder_a_user"],
            ids["elder_b"],
            ids["elder_b_user"],
        )

        # Pending family membership must NOT grant access
        fm_a_id = str(uuid4())
        await conn.execute(
            "INSERT INTO public.family_memberships "
            "(id, elder_id, family_user_id, relationship, permission_level, status) "
            "VALUES ($1::uuid, $2::uuid, $3::uuid, 'daughter', 'CARE_MANAGER', 'PENDING')",
            fm_a_id,
            ids["elder_a"],
            ids["family_a"],
        )
        pending_rows = await as_user(
            ids["family_a"],
            lambda: conn.fetch(
                "SELECT id FROM public.elder_profiles WHERE id = $1::uuid", ids["elder_a"]
            ),
        )
        assert pending_rows == []

        # Activate Family A and Caretaker A for Elder A
        await conn.execute(
            "UPDATE public.family_memberships SET status = 'ACTIVE' WHERE id = $1::uuid", fm_a_id
        )
        ca_a_id = str(uuid4())
        await conn.execute(
            "INSERT INTO public.caretaker_assignments "
            "(id, elder_id, caretaker_user_id, permission_level, status) "
            "VALUES ($1::uuid, $2::uuid, $3::uuid, 'CARE_ASSISTANT', 'ACTIVE')",
            ca_a_id,
            ids["elder_a"],
            ids["caretaker_a"],
        )

        # Family A & Caretaker A see Elder A, NOT Elder B
        fam_a_seen = await as_user(
            ids["family_a"], lambda: conn.fetch("SELECT id::text FROM public.elder_profiles")
        )
        assert [r["id"] for r in fam_a_seen] == [ids["elder_a"]]

        ct_a_seen = await as_user(
            ids["caretaker_a"], lambda: conn.fetch("SELECT id::text FROM public.elder_profiles")
        )
        assert [r["id"] for r in ct_a_seen] == [ids["elder_a"]]

        # Unrelated user sees zero elders
        stranger_seen = await as_user(
            ids["stranger"], lambda: conn.fetch("SELECT id::text FROM public.elder_profiles")
        )
        assert stranger_seen == []

        # User cannot insert self-assigned role or modify another user's profile
        with pytest.raises(asyncpg.PostgresError):
            await as_user(
                ids["stranger"],
                lambda: conn.execute(
                    "INSERT INTO public.user_roles (id, user_id, role) "
                    "VALUES ($1::uuid, $2::uuid, 'FAMILY')",
                    str(uuid4()),
                    ids["stranger"],
                ),
            )

        updated = await as_user(
            ids["stranger"],
            lambda: conn.execute(
                "UPDATE public.profiles SET full_name = 'Hacked' WHERE id = $1::uuid",
                ids["elder_a_user"],
            ),
        )
        assert updated == "UPDATE 0"

        # Revocation removes access immediately
        await conn.execute(
            "UPDATE public.family_memberships SET status = 'REVOKED' WHERE id = $1::uuid", fm_a_id
        )
        await conn.execute(
            "UPDATE public.caretaker_assignments "
            "SET status = 'REVOKED', revoked_at = now() WHERE id = $1::uuid",
            ca_a_id,
        )
        assert (
            await as_user(
                ids["family_a"],
                lambda: conn.fetch(
                    "SELECT id FROM public.elder_profiles WHERE id = $1::uuid", ids["elder_a"]
                ),
            )
            == []
        )
        assert (
            await as_user(
                ids["caretaker_a"],
                lambda: conn.fetch(
                    "SELECT id FROM public.elder_profiles WHERE id = $1::uuid", ids["elder_a"]
                ),
            )
            == []
        )
    finally:
        await conn.execute(
            "DELETE FROM public.elder_profiles WHERE id = ANY($1::uuid[])",
            [ids["elder_a"], ids["elder_b"]],
        )
        await conn.execute(
            "DELETE FROM public.profiles WHERE id = ANY($1::uuid[])",
            [
                ids["elder_a_user"],
                ids["elder_b_user"],
                ids["family_a"],
                ids["family_b"],
                ids["caretaker_a"],
                ids["caretaker_b"],
                ids["stranger"],
            ],
        )
        await conn.close()
