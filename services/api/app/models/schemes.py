"""SQLAlchemy models for Modules B, C, and D: schemes, eligibility evaluations, and applications."""

from datetime import UTC, datetime
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    String,
    Text,
    UniqueConstraint,
    Uuid,
    func,
)
from sqlalchemy.dialects import postgresql
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin

JSON_VARIANT = JSON().with_variant(postgresql.JSONB(astext_type=Text()), "postgresql")


def _utc_now() -> datetime:
    return datetime.now(UTC)


class GovernmentScheme(TimestampMixin, Base):
    """Government welfare scheme metadata and declarative eligibility rule specification."""

    __tablename__ = "government_schemes"
    __table_args__ = (
        CheckConstraint(
            "authority_level IN ('CENTRAL', 'STATE')",
            name="authority_level_valid",
        ),
        CheckConstraint(
            "category IN ("
            "'SENIOR_CITIZEN_WELFARE', 'PENSION', 'HEALTHCARE', 'FINANCIAL_ASSISTANCE', "
            "'DISABILITY_SUPPORT', 'HOUSING', 'FOOD_SECURITY', 'STATE_WELFARE', 'CENTRAL_WELFARE'"
            ")",
            name="category_valid",
        ),
        CheckConstraint(
            "source_type IN ('VERIFIED_OFFICIAL', 'ADMIN_MANAGED', 'UNVERIFIED_COMMUNITY')",
            name="source_type_valid",
        ),
        Index("ix_government_schemes_active_category", "is_active", "category"),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    slug: Mapped[str] = mapped_column(String(120), nullable=False, unique=True)
    title: Mapped[str] = mapped_column(String(240), nullable=False)
    title_hi: Mapped[str | None] = mapped_column(String(240), nullable=True)
    title_mr: Mapped[str | None] = mapped_column(String(240), nullable=True)
    authority: Mapped[str] = mapped_column(String(200), nullable=False)
    authority_level: Mapped[str] = mapped_column(String(20), nullable=False)
    state_code: Mapped[str | None] = mapped_column(String(16), nullable=True)
    category: Mapped[str] = mapped_column(String(48), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    benefits_summary: Mapped[str] = mapped_column(Text, nullable=False)
    application_process: Mapped[str] = mapped_column(Text, nullable=False)
    official_source_url: Mapped[str] = mapped_column(String(500), nullable=False)
    required_document_categories: Mapped[list[str]] = mapped_column(
        JSON_VARIANT, nullable=False, default=list
    )
    eligibility_rules: Mapped[list[dict[str, Any]]] = mapped_column(
        JSON_VARIANT, nullable=False, default=list
    )
    rule_version: Mapped[str] = mapped_column(
        String(32), nullable=False, default="2026.1", server_default="2026.1"
    )
    is_verified: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default="false"
    )
    source_type: Mapped[str] = mapped_column(
        String(32), nullable=False, default="VERIFIED_OFFICIAL", server_default="VERIFIED_OFFICIAL"
    )
    last_verified_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    is_active: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default="true"
    )
    created_by_user_id: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("profiles.id", ondelete="SET NULL"),
        nullable=True,
    )


class SavedScheme(Base):
    """User-bookmarked government welfare scheme for review or comparison."""

    __tablename__ = "saved_schemes"
    __table_args__ = (
        UniqueConstraint("user_id", "scheme_id", name="uq_saved_schemes_user_scheme"),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    user_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    elder_id: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("elder_profiles.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )
    scheme_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("government_schemes.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    notes: Mapped[str | None] = mapped_column(String(500), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now, server_default=func.now()
    )


class EligibilityEvaluation(Base):
    """Stored explainable rule-engine evaluation snapshot for an elder and scheme."""

    __tablename__ = "eligibility_evaluations"
    __table_args__ = (
        CheckConstraint(
            "result_status IN ('ELIGIBLE', 'POTENTIALLY_ELIGIBLE', "
            "'INELIGIBLE', 'INSUFFICIENT_INFO')",
            name="result_status_valid",
        ),
        Index("ix_eligibility_elder_scheme_eval", "elder_id", "scheme_id", "evaluated_at"),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    elder_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("elder_profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    scheme_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("government_schemes.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    evaluated_by_user_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("profiles.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    rule_version: Mapped[str] = mapped_column(String(32), nullable=False)
    result_status: Mapped[str] = mapped_column(String(32), nullable=False)
    input_snapshot: Mapped[dict[str, Any]] = mapped_column(
        JSON_VARIANT, nullable=False, default=dict
    )
    matched_rules: Mapped[list[dict[str, Any]]] = mapped_column(
        JSON_VARIANT, nullable=False, default=list
    )
    unmet_rules: Mapped[list[dict[str, Any]]] = mapped_column(
        JSON_VARIANT, nullable=False, default=list
    )
    missing_inputs: Mapped[list[str]] = mapped_column(JSON_VARIANT, nullable=False, default=list)
    missing_documents: Mapped[list[str]] = mapped_column(JSON_VARIANT, nullable=False, default=list)
    contradictions: Mapped[list[str]] = mapped_column(JSON_VARIANT, nullable=False, default=list)
    rule_sources: Mapped[list[str]] = mapped_column(JSON_VARIANT, nullable=False, default=list)
    disclaimer: Mapped[str] = mapped_column(String(400), nullable=False)
    evaluated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now, server_default=func.now()
    )


class BenefitApplication(TimestampMixin, Base):
    """Guided benefit application tracking record (never claims fake direct portal submission)."""

    __tablename__ = "benefit_applications"
    __table_args__ = (
        CheckConstraint(
            "status IN ("
            "'DRAFT', 'READY_FOR_REVIEW', 'SUBMITTED', 'UNDER_REVIEW', "
            "'ADDITIONAL_INFORMATION_REQUIRED', 'APPROVED', 'REJECTED', 'WITHDRAWN'"
            ")",
            name="status_valid",
        ),
        CheckConstraint(
            "submission_mode IN ('GUIDED_MANUAL', 'OFFICIAL_PORTAL_REDIRECT')",
            name="submission_mode_valid",
        ),
        Index("ix_benefit_applications_elder_status", "elder_id", "status"),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    elder_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("elder_profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    scheme_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("government_schemes.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    eligibility_evaluation_id: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("eligibility_evaluations.id", ondelete="SET NULL"),
        nullable=True,
    )
    created_by_user_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("profiles.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    status: Mapped[str] = mapped_column(
        String(40), nullable=False, default="DRAFT", server_default="DRAFT"
    )
    applicant_snapshot: Mapped[dict[str, Any]] = mapped_column(
        JSON_VARIANT, nullable=False, default=dict
    )
    submission_mode: Mapped[str] = mapped_column(
        String(32), nullable=False, default="GUIDED_MANUAL", server_default="GUIDED_MANUAL"
    )
    official_portal_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    external_reference_number: Mapped[str | None] = mapped_column(String(120), nullable=True)
    submitted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_status_changed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    next_followup_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )


class ApplicationDocument(Base):
    """Document attached from the elder vault to a benefit application."""

    __tablename__ = "application_documents"
    __table_args__ = (
        UniqueConstraint("application_id", "document_id", name="uq_application_documents_app_doc"),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    application_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("benefit_applications.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    document_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("documents.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    elder_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("elder_profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    required_category: Mapped[str | None] = mapped_column(String(48), nullable=True)
    attached_by_user_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("profiles.id", ondelete="RESTRICT"),
        nullable=False,
    )
    notes: Mapped[str | None] = mapped_column(String(300), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now, server_default=func.now()
    )


class ApplicationStatusHistory(Base):
    """Immutable audit trail for application lifecycle transitions."""

    __tablename__ = "application_status_history"
    __table_args__ = (Index("ix_app_status_history_app_created", "application_id", "created_at"),)

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    application_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("benefit_applications.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    elder_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("elder_profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    changed_by_user_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("profiles.id", ondelete="RESTRICT"),
        nullable=False,
    )
    from_status: Mapped[str | None] = mapped_column(String(40), nullable=True)
    to_status: Mapped[str] = mapped_column(String(40), nullable=False)
    notes: Mapped[str | None] = mapped_column(String(400), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now, server_default=func.now()
    )
