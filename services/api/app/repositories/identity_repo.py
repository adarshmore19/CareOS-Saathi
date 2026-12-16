"""Async SQLAlchemy repository for identity, elders, relationships, consent, and audit logs."""

from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.identity import (
    AuditLog,
    CaretakerAssignment,
    ConsentRecord,
    ElderProfile,
    FamilyMembership,
    Invitation,
    Profile,
    UserRole,
)
from app.repositories.base import BaseRepository


class IdentityRepository(BaseRepository):
    """Data-access layer for Phase 1 identity and authorization records."""

    def __init__(self, session: AsyncSession) -> None:
        super().__init__(session)

    async def get_profile(self, user_id: UUID) -> Profile | None:
        stmt = select(Profile).options(selectinload(Profile.roles)).where(Profile.id == user_id)
        return await self.session.scalar(stmt)

    async def get_profile_by_email(self, email: str) -> Profile | None:
        stmt = (
            select(Profile)
            .options(selectinload(Profile.roles))
            .where(Profile.email == email.strip().lower())
        )
        return await self.session.scalar(stmt)

    async def create_profile(
        self,
        *,
        user_id: UUID,
        full_name: str,
        email: str,
        phone: str | None,
        preferred_language: str,
        onboarding_completed: bool,
    ) -> Profile:
        profile = Profile(
            id=user_id,
            full_name=full_name,
            email=email.strip().lower(),
            phone=phone,
            preferred_language=preferred_language,
            onboarding_completed=onboarding_completed,
        )
        self.session.add(profile)
        await self.session.flush()
        return profile

    async def ensure_role(self, user_id: UUID, role: str) -> UserRole:
        stmt = select(UserRole).where(UserRole.user_id == user_id, UserRole.role == role)
        existing = await self.session.scalar(stmt)
        if existing is not None:
            return existing
        user_role = UserRole(user_id=user_id, role=role)
        self.session.add(user_role)
        await self.session.flush()
        return user_role

    async def get_user_roles(self, user_id: UUID) -> list[str]:
        stmt = select(UserRole.role).where(UserRole.user_id == user_id)
        rows = await self.session.scalars(stmt)
        return list(rows)

    async def get_elder_by_id(self, elder_id: UUID) -> ElderProfile | None:
        stmt = select(ElderProfile).where(ElderProfile.id == elder_id)
        return await self.session.scalar(stmt)

    async def get_elder_by_user_id(self, user_id: UUID) -> ElderProfile | None:
        stmt = select(ElderProfile).where(ElderProfile.user_id == user_id)
        return await self.session.scalar(stmt)

    async def list_accessible_elders(self, user_id: UUID) -> list[ElderProfile]:
        family_subq = select(FamilyMembership.elder_id).where(
            FamilyMembership.family_user_id == user_id,
            FamilyMembership.status == "ACTIVE",
        )
        caretaker_subq = select(CaretakerAssignment.elder_id).where(
            CaretakerAssignment.caretaker_user_id == user_id,
            CaretakerAssignment.status == "ACTIVE",
        )
        stmt = (
            select(ElderProfile)
            .where(
                or_(
                    ElderProfile.user_id == user_id,
                    ElderProfile.id.in_(family_subq),
                    ElderProfile.id.in_(caretaker_subq),
                )
            )
            .order_by(ElderProfile.created_at.desc())
        )
        rows = await self.session.scalars(stmt)
        return list(rows)

    async def create_elder_profile(self, **kwargs: Any) -> ElderProfile:
        elder = ElderProfile(**kwargs)
        self.session.add(elder)
        await self.session.flush()
        return elder

    async def get_family_membership(
        self, elder_id: UUID, family_user_id: UUID
    ) -> FamilyMembership | None:
        stmt = select(FamilyMembership).where(
            FamilyMembership.elder_id == elder_id,
            FamilyMembership.family_user_id == family_user_id,
        )
        return await self.session.scalar(stmt)

    async def get_family_membership_by_id(
        self, elder_id: UUID, membership_id: UUID
    ) -> FamilyMembership | None:
        stmt = select(FamilyMembership).where(
            FamilyMembership.id == membership_id,
            FamilyMembership.elder_id == elder_id,
        )
        return await self.session.scalar(stmt)

    async def list_family_memberships(self, elder_id: UUID) -> list[FamilyMembership]:
        stmt = (
            select(FamilyMembership)
            .options(selectinload(FamilyMembership.family_user))
            .where(FamilyMembership.elder_id == elder_id)
            .order_by(FamilyMembership.created_at.asc())
        )
        rows = await self.session.scalars(stmt)
        return list(rows)

    async def get_caretaker_assignment(
        self, elder_id: UUID, caretaker_user_id: UUID
    ) -> CaretakerAssignment | None:
        stmt = select(CaretakerAssignment).where(
            CaretakerAssignment.elder_id == elder_id,
            CaretakerAssignment.caretaker_user_id == caretaker_user_id,
        )
        return await self.session.scalar(stmt)

    async def get_caretaker_assignment_by_id(
        self, elder_id: UUID, assignment_id: UUID
    ) -> CaretakerAssignment | None:
        stmt = select(CaretakerAssignment).where(
            CaretakerAssignment.id == assignment_id,
            CaretakerAssignment.elder_id == elder_id,
        )
        return await self.session.scalar(stmt)

    async def list_caretaker_assignments(self, elder_id: UUID) -> list[CaretakerAssignment]:
        stmt = (
            select(CaretakerAssignment)
            .options(selectinload(CaretakerAssignment.caretaker_user))
            .where(CaretakerAssignment.elder_id == elder_id)
            .order_by(CaretakerAssignment.assigned_at.asc())
        )
        rows = await self.session.scalars(stmt)
        return list(rows)

    async def list_consents(self, elder_id: UUID) -> list[ConsentRecord]:
        stmt = (
            select(ConsentRecord)
            .where(ConsentRecord.elder_id == elder_id)
            .order_by(ConsentRecord.granted_at.desc())
        )
        rows = await self.session.scalars(stmt)
        return list(rows)

    async def get_consent_by_id(self, elder_id: UUID, consent_id: UUID) -> ConsentRecord | None:
        stmt = select(ConsentRecord).where(
            ConsentRecord.id == consent_id,
            ConsentRecord.elder_id == elder_id,
        )
        return await self.session.scalar(stmt)

    async def create_consent(
        self, *, elder_id: UUID, granted_by_user_id: UUID, consent_type: str
    ) -> ConsentRecord:
        record = ConsentRecord(
            elder_id=elder_id,
            granted_by_user_id=granted_by_user_id,
            consent_type=consent_type,
            status="GRANTED",
            granted_at=datetime.now(UTC),
        )
        self.session.add(record)
        await self.session.flush()
        return record

    async def create_invitation(self, **kwargs: Any) -> Invitation:
        invitation = Invitation(**kwargs)
        self.session.add(invitation)
        await self.session.flush()
        return invitation

    async def get_invitation_by_token_hash(self, token_hash: str) -> Invitation | None:
        stmt = select(Invitation).where(Invitation.token_hash == token_hash)
        return await self.session.scalar(stmt)

    async def get_invitation_by_id(self, invitation_id: UUID) -> Invitation | None:
        stmt = select(Invitation).where(Invitation.id == invitation_id)
        return await self.session.scalar(stmt)

    async def list_invitations_for_elder(self, elder_id: UUID) -> list[Invitation]:
        stmt = (
            select(Invitation)
            .where(Invitation.elder_id == elder_id)
            .order_by(Invitation.created_at.desc())
        )
        rows = await self.session.scalars(stmt)
        return list(rows)

    async def list_pending_invitations_for_email(self, email: str) -> list[Invitation]:
        now = datetime.now(UTC)
        stmt = (
            select(Invitation)
            .where(
                Invitation.invitee_email == email.strip().lower(),
                Invitation.accepted_at.is_(None),
                Invitation.revoked_at.is_(None),
                Invitation.expires_at > now,
            )
            .order_by(Invitation.created_at.desc())
        )
        rows = await self.session.scalars(stmt)
        return list(rows)

    async def append_audit_log(
        self,
        *,
        actor_user_id: UUID | None,
        action: str,
        resource_type: str,
        resource_id: UUID | None = None,
        metadata: dict[str, Any] | None = None,
    ) -> AuditLog:
        log = AuditLog(
            actor_user_id=actor_user_id,
            action=action,
            resource_type=resource_type,
            resource_id=resource_id,
            audit_metadata=metadata or {},
            created_at=datetime.now(UTC),
        )
        self.session.add(log)
        await self.session.flush()
        return log
