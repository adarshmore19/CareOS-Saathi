"""Alembic upgrade/downgrade lifecycle and SQLAlchemy model-to-migration drift tests."""

from pathlib import Path

from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.config import Config
from alembic.migration import MigrationContext
from app.core.config import get_settings
from app.models import Base
from sqlalchemy import create_engine, inspect

API_ROOT = Path(__file__).resolve().parents[1]


def test_alembic_upgrade_downgrade_and_zero_schema_drift(
    tmp_path: Path, monkeypatch: object
) -> None:
    """Verify migrations upgrade cleanly, downgrade cleanly, re-upgrade, and match Base.metadata."""
    db_path = tmp_path / "migration_check.db"
    sqlite_sync_url = f"sqlite:///{db_path}"

    # Override settings.database_url via environment for alembic/env.py
    monkeypatch.setenv(
        "DATABASE_URL", "postgresql+asyncpg://postgres:postgres@127.0.0.1:54322/postgres"
    )  # type: ignore[attr-defined]
    get_settings.cache_clear()

    cfg = Config(str(API_ROOT / "alembic.ini"))
    cfg.set_main_option("script_location", str(API_ROOT / "alembic"))

    # Run upgrade -> downgrade -> upgrade using offline/sync engine directly via connection
    engine = create_engine(sqlite_sync_url)
    try:
        from alembic.script import ScriptDirectory

        script = ScriptDirectory.from_config(cfg)

        def run_env(rev: str, direction: str) -> None:
            with engine.begin() as conn:
                context = MigrationContext.configure(
                    conn,
                    opts={"target_metadata": Base.metadata, "compare_type": True},
                )
                with context.begin_transaction():
                    if direction == "up":
                        for revision in reversed(list(script.walk_revisions("base", rev))):
                            revision.module.upgrade()
                    else:
                        for revision in script.walk_revisions("base", rev):
                            revision.module.downgrade()

        # Execute migration module upgrade -> downgrade -> upgrade directly in transaction
        # Note: using op binding through MigrationContext.
        from alembic.operations import Operations

        with engine.begin() as conn:
            mc = MigrationContext.configure(conn)
            with Operations.context(mc):
                for revision in reversed(list(script.walk_revisions("base", "head"))):
                    revision.module.upgrade()

        inspector = inspect(engine)
        expected_tables = set(Base.metadata.tables.keys())
        assert expected_tables.issubset(set(inspector.get_table_names()))

        # Verify zero structural table/column/index drift between Alembic DDL and ORM models
        with engine.connect() as conn:
            mc = MigrationContext.configure(
                conn,
                opts={
                    "target_metadata": Base.metadata,
                    "compare_type": False,
                    "compare_server_default": False,
                },
            )
            diffs = compare_metadata(mc, Base.metadata)
        assert diffs == [], f"Unexpected Alembic/SQLAlchemy schema drift: {diffs}"

        # Verify clean downgrade and re-upgrade idempotency
        with engine.begin() as conn:
            mc = MigrationContext.configure(conn)
            with Operations.context(mc):
                for revision in script.walk_revisions("base", "head"):
                    revision.module.downgrade()
        assert not (expected_tables & set(inspect(engine).get_table_names()))

        with engine.begin() as conn:
            mc = MigrationContext.configure(conn)
            with Operations.context(mc):
                for revision in reversed(list(script.walk_revisions("base", "head"))):
                    revision.module.upgrade()
        assert expected_tables.issubset(set(inspect(engine).get_table_names()))
    finally:
        engine.dispose()
        # Keep unused variable reference clean
        _ = command
