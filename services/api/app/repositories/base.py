"""Base repository holding an injected async SQLAlchemy session."""

from sqlalchemy.ext.asyncio import AsyncSession


class BaseRepository:
    """Shared base for future domain repositories."""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session
