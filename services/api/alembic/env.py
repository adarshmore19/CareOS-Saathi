"""Async Alembic migration environment for CareOS Saathi."""

import asyncio
from logging.config import fileConfig

from alembic import context
from app.core.config import get_settings
from app.core.database import is_transaction_pooler_url, prepare_asyncpg_connection
from app.models import Base
from sqlalchemy import pool
from sqlalchemy.engine import Connection
from sqlalchemy.ext.asyncio import create_async_engine

config = context.config

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata

# Only manage tables in the public schema created by SQLAlchemy models;
# leave Supabase internal schemas (auth, storage, realtime, etc.) untouched.
MANAGED_SCHEMAS = {"public"}


def include_object(
    _object: object,
    _name: str | None,
    type_: str,
    _reflected: bool,
    _compare_to: object,
) -> bool:
    """Filter Alembic autogenerate scope to backend-owned public tables."""
    if type_ == "table":
        schema = getattr(_object, "schema", None)
        return schema is None or schema in MANAGED_SCHEMAS
    return True


def _get_database_url() -> str:
    return get_settings().database_url


def run_migrations_offline() -> None:
    """Run migrations in 'offline' mode."""
    context.configure(
        url=_get_database_url(),
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        include_object=include_object,
        compare_type=True,
    )

    with context.begin_transaction():
        context.run_migrations()


def do_run_migrations(connection: Connection) -> None:
    """Execute migrations using an active synchronous connection."""
    context.configure(
        connection=connection,
        target_metadata=target_metadata,
        include_object=include_object,
        compare_type=True,
    )

    with context.begin_transaction():
        context.run_migrations()


async def run_async_migrations() -> None:
    """Create an async engine and run migrations inside run_sync."""
    settings = get_settings()
    if is_transaction_pooler_url(settings.database_url):
        raise RuntimeError(
            "Alembic migrations must use Supabase Direct (port 5432) or Session Pooler (5432), "
            "not Transaction Pooler (port 6543)."
        )

    clean_url, connect_args = prepare_asyncpg_connection(settings)
    connectable = create_async_engine(
        clean_url,
        poolclass=pool.NullPool,
        connect_args=connect_args,
    )

    async with connectable.connect() as connection:
        await connection.run_sync(do_run_migrations)

    await connectable.dispose()


def run_migrations_online() -> None:
    """Run migrations in 'online' mode."""
    asyncio.run(run_async_migrations())


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
