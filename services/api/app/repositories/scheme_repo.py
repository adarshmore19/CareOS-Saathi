"""Async repository for Module B schemes, Module C evaluations, and Module D applications."""

from uuid import UUID

from sqlalchemy import desc, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.schemes import (
    ApplicationDocument,
    ApplicationStatusHistory,
    BenefitApplication,
    EligibilityEvaluation,
    GovernmentScheme,
    SavedScheme,
)
from app.repositories.base import BaseRepository


class SchemeRepository(BaseRepository):
    """Data-access layer for schemes, saved bookmarks, eligibility evaluations, and applications."""

    def __init__(self, session: AsyncSession) -> None:
        super().__init__(session)

    # ---- Schemes ----

    async def list_schemes(
        self,
        *,
        category: str | None = None,
        authority_level: str | None = None,
        state_code: str | None = None,
        query: str | None = None,
        include_inactive: bool = False,
    ) -> list[GovernmentScheme]:
        stmt = select(GovernmentScheme)
        if not include_inactive:
            stmt = stmt.where(GovernmentScheme.is_active.is_(True))
        if category:
            stmt = stmt.where(GovernmentScheme.category == category)
        if authority_level:
            stmt = stmt.where(GovernmentScheme.authority_level == authority_level)
        if state_code:
            upper_state = state_code.strip().upper()
            stmt = stmt.where(
                or_(
                    GovernmentScheme.state_code == upper_state,
                    GovernmentScheme.state_code == "ALL",
                    GovernmentScheme.state_code.is_(None),
                )
            )
        if query and query.strip():
            pattern = f"%{query.strip()}%"
            stmt = stmt.where(
                or_(
                    GovernmentScheme.title.ilike(pattern),
                    GovernmentScheme.description.ilike(pattern),
                    GovernmentScheme.authority.ilike(pattern),
                    GovernmentScheme.benefits_summary.ilike(pattern),
                )
            )
        stmt = stmt.order_by(desc(GovernmentScheme.is_verified), GovernmentScheme.title.asc())
        rows = await self.session.scalars(stmt)
        return list(rows)

    async def get_scheme_by_id(self, scheme_id: UUID) -> GovernmentScheme | None:
        return await self.session.scalar(
            select(GovernmentScheme).where(GovernmentScheme.id == scheme_id)
        )

    async def get_scheme_by_slug(self, slug: str) -> GovernmentScheme | None:
        return await self.session.scalar(
            select(GovernmentScheme).where(GovernmentScheme.slug == slug)
        )

    async def get_schemes_by_ids(self, scheme_ids: list[UUID]) -> list[GovernmentScheme]:
        if not scheme_ids:
            return []
        stmt = select(GovernmentScheme).where(GovernmentScheme.id.in_(scheme_ids))
        rows = await self.session.scalars(stmt)
        return list(rows)

    async def add_scheme(self, scheme: GovernmentScheme) -> GovernmentScheme:
        self.session.add(scheme)
        await self.session.flush()
        return scheme

    # ---- Saved Schemes ----

    async def list_saved_schemes(self, user_id: UUID) -> list[SavedScheme]:
        stmt = (
            select(SavedScheme)
            .where(SavedScheme.user_id == user_id)
            .order_by(desc(SavedScheme.created_at))
        )
        rows = await self.session.scalars(stmt)
        return list(rows)

    async def get_saved_scheme(self, user_id: UUID, scheme_id: UUID) -> SavedScheme | None:
        stmt = select(SavedScheme).where(
            SavedScheme.user_id == user_id,
            SavedScheme.scheme_id == scheme_id,
        )
        return await self.session.scalar(stmt)

    async def add_saved_scheme(self, saved: SavedScheme) -> SavedScheme:
        self.session.add(saved)
        await self.session.flush()
        return saved

    async def delete_saved_scheme(self, saved: SavedScheme) -> None:
        await self.session.delete(saved)
        await self.session.flush()

    # ---- Eligibility Evaluations ----

    async def add_evaluation(self, evaluation: EligibilityEvaluation) -> EligibilityEvaluation:
        self.session.add(evaluation)
        await self.session.flush()
        return evaluation

    async def get_evaluation(
        self, elder_id: UUID, evaluation_id: UUID
    ) -> EligibilityEvaluation | None:
        stmt = select(EligibilityEvaluation).where(
            EligibilityEvaluation.elder_id == elder_id,
            EligibilityEvaluation.id == evaluation_id,
        )
        return await self.session.scalar(stmt)

    async def list_evaluations(
        self, elder_id: UUID, *, scheme_id: UUID | None = None
    ) -> list[EligibilityEvaluation]:
        stmt = select(EligibilityEvaluation).where(EligibilityEvaluation.elder_id == elder_id)
        if scheme_id is not None:
            stmt = stmt.where(EligibilityEvaluation.scheme_id == scheme_id)
        stmt = stmt.order_by(desc(EligibilityEvaluation.evaluated_at)).limit(50)
        rows = await self.session.scalars(stmt)
        return list(rows)

    # ---- Benefit Applications ----

    async def add_application(self, app_row: BenefitApplication) -> BenefitApplication:
        self.session.add(app_row)
        await self.session.flush()
        return app_row

    async def list_applications(self, elder_id: UUID) -> list[BenefitApplication]:
        stmt = (
            select(BenefitApplication)
            .where(BenefitApplication.elder_id == elder_id)
            .order_by(desc(BenefitApplication.created_at))
        )
        rows = await self.session.scalars(stmt)
        return list(rows)

    async def get_application(
        self, elder_id: UUID, application_id: UUID
    ) -> BenefitApplication | None:
        stmt = select(BenefitApplication).where(
            BenefitApplication.elder_id == elder_id,
            BenefitApplication.id == application_id,
        )
        return await self.session.scalar(stmt)

    async def list_application_documents(self, application_id: UUID) -> list[ApplicationDocument]:
        stmt = (
            select(ApplicationDocument)
            .where(ApplicationDocument.application_id == application_id)
            .order_by(desc(ApplicationDocument.created_at))
        )
        rows = await self.session.scalars(stmt)
        return list(rows)

    async def get_application_document(
        self, application_id: UUID, document_id: UUID
    ) -> ApplicationDocument | None:
        stmt = select(ApplicationDocument).where(
            ApplicationDocument.application_id == application_id,
            ApplicationDocument.document_id == document_id,
        )
        return await self.session.scalar(stmt)

    async def add_application_document(self, row: ApplicationDocument) -> ApplicationDocument:
        self.session.add(row)
        await self.session.flush()
        return row

    async def list_application_history(
        self, application_id: UUID
    ) -> list[ApplicationStatusHistory]:
        stmt = (
            select(ApplicationStatusHistory)
            .where(ApplicationStatusHistory.application_id == application_id)
            .order_by(desc(ApplicationStatusHistory.created_at))
        )
        rows = await self.session.scalars(stmt)
        return list(rows)

    async def add_application_history(
        self, row: ApplicationStatusHistory
    ) -> ApplicationStatusHistory:
        self.session.add(row)
        await self.session.flush()
        return row
