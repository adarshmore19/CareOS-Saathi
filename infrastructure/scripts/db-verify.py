"""Safe non-destructive hybrid database and schema verification script (never prints secrets)."""

import asyncio
import sys
from pathlib import Path

API_DIR = Path(__file__).resolve().parents[2] / "services" / "api"
sys.path.insert(0, str(API_DIR))

from app.core.config import get_settings  # noqa: E402
from app.core.database import create_db_engine, is_transaction_pooler_url  # noqa: E402
from sqlalchemy import text  # noqa: E402

EXPECTED_TABLES = (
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
)


async def main() -> int:
    settings = get_settings()
    if is_transaction_pooler_url(settings.database_url):
        print(
            "WARNING: DATABASE_URL points to Transaction Pooler (port 6543). "
            "Use Direct or Session Pooler (port 5432) for Alembic migrations."
        )

    engine = create_db_engine(settings)
    try:
        async with engine.connect() as conn:
            await conn.execute(text("SELECT 1"))
            version_row = (
                await conn.execute(text("SELECT version_num FROM public.alembic_version"))
            ).scalar_one_or_none()
            table_rows = (
                (
                    await conn.execute(
                        text("SELECT tablename FROM pg_tables WHERE schemaname = 'public'")
                    )
                )
                .scalars()
                .all()
            )
            missing = [t for t in EXPECTED_TABLES if t not in set(table_rows)]

            rls_rows = (
                await conn.execute(
                    text(
                        "SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity "
                        "FROM pg_class c "
                        "JOIN pg_namespace n ON n.oid = c.relnamespace "
                        "WHERE n.nspname = 'public' AND c.relname = ANY(:tables)"
                    ),
                    {"tables": list(EXPECTED_TABLES)},
                )
            ).all()

            bucket_public = (
                await conn.execute(
                    text("SELECT public FROM storage.buckets WHERE id = 'elder-documents'")
                )
            ).scalar_one_or_none()

            print("DB Connectivity: OK")
            print(f"Alembic Revision: {version_row or 'NONE'}")
            print(
                f"Missing Tables: {missing if missing else f'None ({len(EXPECTED_TABLES)}/{len(EXPECTED_TABLES)} present)'}"
            )
            print(f"RLS Configured Tables: {len(rls_rows)}/{len(EXPECTED_TABLES)}")
            print(f"Private Bucket elder-documents: public={bucket_public}")
            return 1 if missing or bucket_public is not False else 0
    except Exception as exc:
        print(
            f"DB Verification Failed ({type(exc).__name__}): "
            "PostgreSQL unreachable or uninitialized."
        )
        return 1
    finally:
        await engine.dispose()


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
