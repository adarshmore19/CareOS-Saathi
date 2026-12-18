"""SQLAlchemy ORM models for Phase 1 identity, relationships, consent, and audit logs."""

from datetime import UTC, date, datetime
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    String,
    Text,
    UniqueConstraint,
    Uuid,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin


def _utc_now() -> datetime:
    return datetime.now(UTC)


class Profile(TimestampMixin, Base):
    """Registered user profile keyed to Supabase Auth user ID."""

    __tablename__ = "profiles"
    __table_args__ = (
        CheckConstraint(
            "preferred_language IN ('en', 'hi', 'mr')",
            name="preferred_language_valid",
        ),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True)
    full_name: Mapped[str] = mapped_column(String(200), nullable=False)
    email: Mapped[str] = mapped_column(String(320), nullable=False, unique=True, index=True)
    phone: Mapped[str | None] = mapped_column(String(32), nullable=True)
    preferred_language: Mapped[str] = mapped_column(
        String(5), nullable=False, default="en", server_default="en"
    )
    avatar_url: Mapped[str | None] = mapped_column(String(512), nullable=True)
    onboarding_completed: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default="false"
    )

    roles: Mapped[list["UserRole"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    elder_profile: Mapped["ElderProfile | None"] = relationship(
        back_populates="user",
        foreign_keys="ElderProfile.user_id",
        uselist=False,
    )


class ElderProfile(TimestampMixin, Base):
    """Elder care subject profile (may or may not have a linked user login)."""

    __tablename__ = "elder_profiles"
    __table_args__ = (
        CheckConstraint(
            "preferred_language IN ('en', 'hi', 'mr')",
            name="preferred_language_valid",
        ),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    user_id: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("profiles.id", ondelete="SET NULL"),
        nullable=True,
        unique=True,
        index=True,
    )
    created_by_user_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("profiles.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    full_name: Mapped[str] = mapped_column(String(200), nullable=False)
    date_of_birth: Mapped[date | None] = mapped_column(Date, nullable=True)
    gender: Mapped[str | None] = mapped_column(String(32), nullable=True)
    phone: Mapped[str | None] = mapped_column(String(32), nullable=True)
    preferred_language: Mapped[str] = mapped_column(
        String(5), nullable=False, default="en", server_default="en"
    )
    address: Mapped[str | None] = mapped_column(Text, nullable=True)

    user: Mapped[Profile | None] = relationship(
        back_populates="elder_profile", foreign_keys=[user_id]
    )
    family_memberships: Mapped[list["FamilyMembership"]] = relationship(
        back_populates="elder", cascade="all, delete-orphan"
    )
    caretaker_assignments: Mapped[list["CaretakerAssignment"]] = relationship(
        back_populates="elder", cascade="all, delete-orphan"
    )
    consent_records: Mapped[list["ConsentRecord"]] = relationship(
        back_populates="elder", cascade="all, delete-orphan"
    )


class UserRole(Base):
    """Non-privileged application role assigned to a registered user."""

    __tablename__ = "user_roles"
    __table_args__ = (
        UniqueConstraint("user_id", "role", name="uq_user_roles_user_id_role"),
        CheckConstraint(
            "role IN ('ELDER', 'FAMILY', 'CARETAKER', 'ADMIN')",
            name="role_valid",
        ),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    user_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    role: Mapped[str] = mapped_column(String(20), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now, server_default=func.now()
    )

    user: Mapped[Profile] = relationship(back_populates="roles")


class FamilyMembership(TimestampMixin, Base):
    """Explicit relationship linking a family user to an elder profile."""

    __tablename__ = "family_memberships"
    __table_args__ = (
        UniqueConstraint("elder_id", "family_user_id", name="uq_family_elder_user"),
        CheckConstraint(
            "permission_level IN ('VIEW_ONLY', 'CARE_MANAGER', 'FULL_GUARDIAN')",
            name="permission_level_valid",
        ),
        CheckConstraint(
            "status IN ('PENDING', 'ACTIVE', 'REVOKED')",
            name="status_valid",
        ),
        Index("ix_family_memberships_user_status", "family_user_id", "status"),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    elder_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("elder_profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    family_user_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    relationship_label: Mapped[str] = mapped_column("relationship", String(64), nullable=False)
    permission_level: Mapped[str] = mapped_column(String(32), nullable=False)
    status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="ACTIVE", server_default="ACTIVE"
    )

    elder: Mapped[ElderProfile] = relationship(back_populates="family_memberships")
    family_user: Mapped[Profile] = relationship(foreign_keys=[family_user_id])


class CaretakerAssignment(Base):
    """Explicit assignment linking a caretaker user to an elder profile."""

    __tablename__ = "caretaker_assignments"
    __table_args__ = (
        UniqueConstraint("elder_id", "caretaker_user_id", name="uq_caretaker_elder_user"),
        CheckConstraint(
            "permission_level IN ('VIEW_ONLY', 'CARE_ASSISTANT')",
            name="permission_level_valid",
        ),
        CheckConstraint(
            "status IN ('ACTIVE', 'REVOKED')",
            name="status_valid",
        ),
        Index("ix_caretaker_assignments_user_status", "caretaker_user_id", "status"),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    elder_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("elder_profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    caretaker_user_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    permission_level: Mapped[str] = mapped_column(String(32), nullable=False)
    status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="ACTIVE", server_default="ACTIVE"
    )
    assigned_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now, server_default=func.now()
    )
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    elder: Mapped[ElderProfile] = relationship(back_populates="caretaker_assignments")
    caretaker_user: Mapped[Profile] = relationship(foreign_keys=[caretaker_user_id])


class ConsentRecord(Base):
    """Auditable consent record for elder care and data-processing permissions."""

    __tablename__ = "consent_records"
    __table_args__ = (
        CheckConstraint(
            "status IN ('GRANTED', 'REVOKED')",
            name="status_valid",
        ),
        Index("ix_consent_records_elder_type_status", "elder_id", "consent_type", "status"),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    elder_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("elder_profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    granted_by_user_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("profiles.id", ondelete="RESTRICT"),
        nullable=False,
    )
    consent_type: Mapped[str] = mapped_column(String(64), nullable=False)
    status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="GRANTED", server_default="GRANTED"
    )
    granted_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now, server_default=func.now()
    )
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    elder: Mapped[ElderProfile] = relationship(back_populates="consent_records")


class Invitation(Base):
    """Single-use hashed invitation token for family or caretaker onboarding."""

    __tablename__ = "invitations"
    __table_args__ = (
        CheckConstraint(
            "intended_role IN ('FAMILY', 'CARETAKER')",
            name="intended_role_valid",
        ),
        Index("ix_invitations_email_role", "invitee_email", "intended_role"),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    elder_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("elder_profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    invited_by_user_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("profiles.id", ondelete="RESTRICT"),
        nullable=False,
    )
    invitee_email: Mapped[str] = mapped_column(String(320), nullable=False)
    intended_role: Mapped[str] = mapped_column(String(20), nullable=False)
    relationship_label: Mapped[str | None] = mapped_column(
        "relationship", String(64), nullable=True
    )
    permission_level: Mapped[str] = mapped_column(String(32), nullable=False)
    token_hash: Mapped[str] = mapped_column(String(64), nullable=False, unique=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    accepted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now, server_default=func.now()
    )


class AuditLog(Base):
    """Append-only security and relationship audit event log (no sensitive PII/medical values)."""

    __tablename__ = "audit_logs"
    __table_args__ = (
        Index("ix_audit_logs_actor_created", "actor_user_id", "created_at"),
        Index("ix_audit_logs_resource", "resource_type", "resource_id"),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    actor_user_id: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("profiles.id", ondelete="SET NULL"),
        nullable=True,
    )
    action: Mapped[str] = mapped_column(String(100), nullable=False)
    resource_type: Mapped[str] = mapped_column(String(64), nullable=False)
    resource_id: Mapped[UUID | None] = mapped_column(Uuid(as_uuid=True), nullable=True)
    audit_metadata: Mapped[dict[str, Any]] = mapped_column(
        "metadata",
        JSON().with_variant(JSONB(), "postgresql"),
        nullable=False,
        default=dict,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now, server_default=func.now()
    )
