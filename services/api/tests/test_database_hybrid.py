"""Hybrid Supabase Cloud PostgreSQL connection, pooler guard, and live DB schema tests."""

import os
from urllib.parse import quote_plus

import asyncpg
import pytest
from app.core.config import Settings
from app.core.database import is_transaction_pooler_url, prepare_asyncpg_connection
from pydantic import ValidationError


def test_hosted_supabase_ssl_pooler_and_encoded_password_handling() -> None:
    """Verify remote TLS, query param stripping, statement cache, and special password parsing."""
    raw_password = "p@ss:w/ord#1%!"
    encoded_password = quote_plus(raw_password)
    url = (
        f"postgresql+asyncpg://postgres.projref:{encoded_password}"
        "@aws-0-ap-south-1.pooler.supabase.com:5432/postgres?sslmode=require&pgbouncer=true"
    )
    settings = Settings(
        _env_file=None,
        database_url=url,
        supabase_url="https://projref.supabase.co",
        supabase_anon_key="anon-key",
    )
    clean_url, connect_args = prepare_asyncpg_connection(settings)

    assert "sslmode" not in clean_url.query
    assert "pgbouncer" not in clean_url.query
    assert clean_url.password == raw_password
    assert connect_args["ssl"] == "require"
    assert connect_args["statement_cache_size"] == 0
    assert connect_args["timeout"] == 10.0
    assert connect_args["command_timeout"] == 30.0


def test_local_postgres_defaults_to_non_ssl_and_rejects_secret_leak_on_bad_url() -> None:
    """Ensure local loopback skips implicit SSL and invalid URLs never echo passwords."""
    local_settings = Settings(
        _env_file=None,
        database_url="postgresql+asyncpg://postgres:postgres@127.0.0.1:54322/postgres",
        supabase_url="http://127.0.0.1:54321",
        supabase_anon_key="anon-key",
    )
    _, connect_args = prepare_asyncpg_connection(local_settings)
    assert "ssl" not in connect_args

    secret_pw = "SuperSecretPasswordWith[Bracket"
    with pytest.raises(ValidationError) as exc_info:
        Settings(
            _env_file=None,
            database_url=f"postgresql+asyncpg://postgres:{secret_pw}@bad host/postgres",
            supabase_url="https://projref.supabase.co",
            supabase_anon_key="anon-key",
        )
    assert secret_pw not in str(exc_info.value)


def test_transaction_pooler_detection_protects_alembic() -> None:
    """Detect port 6543 or pgbouncer=true URLs unsuitable for Alembic DDL locks."""
    assert is_transaction_pooler_url(
        "postgresql+asyncpg://postgres.ref:pw@aws-0-ap-south-1.pooler.supabase.com:6543/postgres"
    )
    assert is_transaction_pooler_url(
        "postgresql+asyncpg://postgres.ref:pw@aws-0-ap-south-1.pooler.supabase.com:5432/postgres?pgbouncer=true"
    )
    assert not is_transaction_pooler_url(
        "postgresql+asyncpg://postgres.ref:pw@aws-0-ap-south-1.pooler.supabase.com:5432/postgres"
    )


async def test_live_hosted_postgres_schema_constraints_and_storage() -> None:
    """Verify hosted PostgreSQL has all 25 tables, Alembic head 20261218_0003, & private bucket."""
    db_url = os.environ.get("TEST_RLS_DATABASE_URL")
    if not db_url:
        pytest.skip("TEST_RLS_DATABASE_URL not set; hosted Supabase PostgreSQL check BLOCKED.")

    conn = await asyncpg.connect(db_url.replace("postgresql+asyncpg://", "postgresql://"))
    try:
        head = await conn.fetchval("SELECT version_num FROM public.alembic_version")
        assert head == "20261218_0003"

        tables = {
            row["tablename"]
            for row in await conn.fetch(
                "SELECT tablename FROM pg_tables WHERE schemaname = 'public'"
            )
        }
        expected = {
            "profiles",
            "elder_profiles",
            "user_roles",
            "family_memberships",
            "caretaker_assignments",
            "consent_records",
            "invitations",
            "audit_logs",
            "medications",
            "medication_schedules",
            "medication_logs",
            "appointments",
            "health_followups",
            "care_tasks",
            "reminders",
            "notifications",
            "notification_preferences",
            "documents",
            "document_history",
            "government_schemes",
            "saved_schemes",
            "eligibility_evaluations",
            "benefit_applications",
            "application_documents",
            "application_status_history",
        }
        assert expected.issubset(tables)

        bucket = await conn.fetchrow(
            "SELECT id, public, file_size_limit, allowed_mime_types "
            "FROM storage.buckets WHERE id = 'elder-documents'"
        )
        assert bucket is not None
        assert bucket["public"] is False
        assert bucket["file_size_limit"] == 10485760
        assert "application/pdf" in bucket["allowed_mime_types"]
    finally:
        await conn.close()
