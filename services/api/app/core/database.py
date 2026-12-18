"""Async SQLAlchemy engine, hosted Supabase TLS/pooler configuration, and connectivity check."""

from collections.abc import AsyncIterator
from time import perf_counter
from typing import Any

import structlog
from sqlalchemy import text
from sqlalchemy.engine import URL, make_url
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from app.core.config import Settings
from app.schemas.health import DependencyCheck

logger = structlog.get_logger(__name__)

LOCAL_HOSTS = frozenset({"127.0.0.1", "localhost", "::1", "postgres", "db", "host.docker.internal"})


def is_transaction_pooler_url(database_url: str) -> bool:
    """Detect Supabase Transaction Pooler (port 6543 or pgbouncer=true), unsafe for Alembic."""
    parsed = make_url(database_url)
    pgbouncer = str(parsed.query.get("pgbouncer", "")).lower() == "true"
    return parsed.port == 6543 or pgbouncer


def prepare_asyncpg_connection(settings: Settings) -> tuple[URL, dict[str, Any]]:
    """Normalize asyncpg URL query parameters and construct safe TLS/pooler connect_args."""
    parsed = make_url(settings.database_url)
    if parsed.drivername == "postgresql":
        parsed = parsed.set(drivername="postgresql+asyncpg")

    query = dict(parsed.query)
    sslmode = str(query.pop("sslmode", "")).lower()
    query.pop("pgbouncer", None)
    clean_url = parsed.set(query=query)

    host = (parsed.host or "").lower()
    use_ssl = (
        settings.db_ssl_require
        if settings.db_ssl_require is not None
        else (sslmode in {"require", "verify-ca", "verify-full"} or host not in LOCAL_HOSTS)
    )

    connect_args: dict[str, Any] = {
        "timeout": settings.db_connect_timeout,
        "command_timeout": settings.db_command_timeout,
        "statement_cache_size": settings.db_statement_cache_size,
    }
    if use_ssl:
        connect_args["ssl"] = "require"

    return clean_url, connect_args


def create_db_engine(settings: Settings) -> AsyncEngine:
    """Create the async SQLAlchemy engine configured for local or hosted Supabase PostgreSQL."""
    clean_url, connect_args = prepare_asyncpg_connection(settings)
    return create_async_engine(
        clean_url,
        pool_size=settings.db_pool_size,
        max_overflow=settings.db_max_overflow,
        pool_pre_ping=True,
        pool_recycle=settings.db_pool_recycle,
        connect_args=connect_args,
        echo=settings.db_echo,
    )


def create_session_factory(engine: AsyncEngine) -> async_sessionmaker[AsyncSession]:
    """Create an async session factory bound to the provided engine."""
    return async_sessionmaker(bind=engine, class_=AsyncSession, expire_on_commit=False)


async def get_db_session(
    session_factory: async_sessionmaker[AsyncSession],
) -> AsyncIterator[AsyncSession]:
    """Yield an async database session and ensure proper cleanup."""
    async with session_factory() as session:
        yield session


async def check_database_health(engine: AsyncEngine) -> DependencyCheck:
    """Verify PostgreSQL connectivity via a lightweight SELECT 1 query."""
    start = perf_counter()
    try:
        async with engine.connect() as conn:
            await conn.execute(text("SELECT 1"))
        latency_ms = round((perf_counter() - start) * 1000, 2)
        return DependencyCheck(status="ok", latency_ms=latency_ms)
    except Exception as exc:
        logger.warning("database_health_check_failed", error_type=type(exc).__name__)
        return DependencyCheck(status="unavailable", latency_ms=None)
