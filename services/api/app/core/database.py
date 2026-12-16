"""Async SQLAlchemy engine, session dependency, and connectivity check."""

from collections.abc import AsyncIterator
from time import perf_counter

import structlog
from sqlalchemy import text
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from app.core.config import Settings
from app.schemas.health import DependencyCheck

logger = structlog.get_logger(__name__)


def create_db_engine(settings: Settings) -> AsyncEngine:
    """Create the async SQLAlchemy engine for PostgreSQL."""
    return create_async_engine(
        settings.database_url,
        pool_size=settings.db_pool_size,
        max_overflow=settings.db_max_overflow,
        pool_pre_ping=True,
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
