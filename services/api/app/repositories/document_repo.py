"""Async repository for Module A elder documents and modification history."""

from datetime import date, timedelta
from uuid import UUID

from sqlalchemy import desc, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.documents import DocumentHistory, ElderDocument
from app.repositories.base import BaseRepository


class DocumentRepository(BaseRepository):
    """Data-access layer for elder document metadata and history."""

    def __init__(self, session: AsyncSession) -> None:
        super().__init__(session)

    async def list_elder_documents(
        self,
        elder_id: UUID,
        *,
        category: str | None = None,
        query: str | None = None,
        expiring_within_days: int | None = None,
        include_archived: bool = False,
        limit: int = 100,
        offset: int = 0,
    ) -> list[ElderDocument]:
        stmt = select(ElderDocument).where(ElderDocument.elder_id == elder_id)
        if not include_archived:
            stmt = stmt.where(ElderDocument.is_archived.is_(False))
        if category:
            stmt = stmt.where(ElderDocument.category == category)
        if query and query.strip():
            pattern = f"%{query.strip()}%"
            stmt = stmt.where(
                or_(
                    ElderDocument.title.ilike(pattern),
                    ElderDocument.description.ilike(pattern),
                    ElderDocument.file_name.ilike(pattern),
                )
            )
        if expiring_within_days is not None:
            today = date.today()
            horizon = today + timedelta(days=expiring_within_days)
            stmt = stmt.where(
                ElderDocument.expiry_date.is_not(None),
                ElderDocument.expiry_date <= horizon,
            )
        stmt = stmt.order_by(desc(ElderDocument.created_at)).limit(limit).offset(offset)
        rows = await self.session.scalars(stmt)
        return list(rows)

    async def get_document(self, elder_id: UUID, document_id: UUID) -> ElderDocument | None:
        stmt = select(ElderDocument).where(
            ElderDocument.elder_id == elder_id,
            ElderDocument.id == document_id,
        )
        return await self.session.scalar(stmt)

    async def list_history(self, elder_id: UUID, document_id: UUID) -> list[DocumentHistory]:
        stmt = (
            select(DocumentHistory)
            .where(
                DocumentHistory.elder_id == elder_id,
                DocumentHistory.document_id == document_id,
            )
            .order_by(desc(DocumentHistory.created_at))
        )
        rows = await self.session.scalars(stmt)
        return list(rows)

    async def list_document_categories_for_elder(self, elder_id: UUID) -> set[str]:
        stmt = select(ElderDocument.category).where(
            ElderDocument.elder_id == elder_id,
            ElderDocument.is_archived.is_(False),
        )
        rows = await self.session.scalars(stmt)
        return set(rows)

    async def add_document(self, doc: ElderDocument) -> ElderDocument:
        self.session.add(doc)
        await self.session.flush()
        return doc

    async def add_history_event(self, event: DocumentHistory) -> DocumentHistory:
        self.session.add(event)
        await self.session.flush()
        return event

    async def delete_document(self, doc: ElderDocument) -> None:
        await self.session.delete(doc)
        await self.session.flush()
