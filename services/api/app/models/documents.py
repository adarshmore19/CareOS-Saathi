"""SQLAlchemy models for Module A document management, OCR extraction, and history."""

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
    Integer,
    String,
    Text,
    Uuid,
    func,
)
from sqlalchemy.dialects import postgresql
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin

JSON_VARIANT = JSON().with_variant(postgresql.JSONB(astext_type=Text()), "postgresql")

DOCUMENT_CATEGORIES = (
    "AADHAAR",
    "PAN",
    "VOTER_ID",
    "INCOME_CERTIFICATE",
    "CASTE_CERTIFICATE",
    "DISABILITY_CERTIFICATE",
    "MEDICAL_PRESCRIPTION",
    "MEDICAL_REPORT",
    "PENSION_DOCUMENT",
    "BANK_DOCUMENT",
    "OTHER_GOVERNMENT_DOCUMENT",
)


def _utc_now() -> datetime:
    return datetime.now(UTC)


class ElderDocument(TimestampMixin, Base):
    """Identity or healthcare document associated with an elder profile."""

    __tablename__ = "documents"
    __table_args__ = (
        CheckConstraint(
            "category IN ("
            "'AADHAAR', 'PAN', 'VOTER_ID', 'INCOME_CERTIFICATE', "
            "'CASTE_CERTIFICATE', 'DISABILITY_CERTIFICATE', 'MEDICAL_PRESCRIPTION', "
            "'MEDICAL_REPORT', 'PENSION_DOCUMENT', 'BANK_DOCUMENT', 'OTHER_GOVERNMENT_DOCUMENT'"
            ")",
            name="category_valid",
        ),
        CheckConstraint(
            "ocr_status IN ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED', 'UNSUPPORTED')",
            name="ocr_status_valid",
        ),
        CheckConstraint("file_size_bytes > 0", name="file_size_positive"),
        Index("ix_documents_elder_category", "elder_id", "category"),
        Index("ix_documents_elder_expiry", "elder_id", "expiry_date"),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    elder_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("elder_profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    uploaded_by_user_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("profiles.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    category: Mapped[str] = mapped_column(String(48), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    file_name: Mapped[str] = mapped_column(String(255), nullable=False)
    mime_type: Mapped[str] = mapped_column(String(120), nullable=False)
    file_size_bytes: Mapped[int] = mapped_column(Integer, nullable=False)
    storage_bucket: Mapped[str] = mapped_column(
        String(100), nullable=False, default="elder-documents", server_default="elder-documents"
    )
    storage_path: Mapped[str] = mapped_column(String(500), nullable=False, unique=True)
    sha256_checksum: Mapped[str] = mapped_column(String(64), nullable=False)
    issue_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    expiry_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    ocr_status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="PENDING", server_default="PENDING"
    )
    ocr_provider: Mapped[str | None] = mapped_column(String(64), nullable=True)
    ocr_raw_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    ocr_extracted_fields: Mapped[dict[str, Any]] = mapped_column(
        JSON_VARIANT, nullable=False, default=dict
    )
    verified_fields: Mapped[dict[str, Any]] = mapped_column(
        JSON_VARIANT, nullable=False, default=dict
    )
    is_verified_by_user: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default="false"
    )
    verified_by_user_id: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("profiles.id", ondelete="SET NULL"),
        nullable=True,
    )
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    ocr_error: Mapped[str | None] = mapped_column(String(300), nullable=True)
    is_archived: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default="false"
    )


class DocumentHistory(Base):
    """Non-PHI audit history for document uploads, OCR runs, edits, and archival."""

    __tablename__ = "document_history"
    __table_args__ = (
        CheckConstraint(
            "event_type IN ("
            "'UPLOADED', 'METADATA_UPDATED', 'OCR_PROCESSED', 'OCR_FAILED', "
            "'FIELDS_CORRECTED', 'ARCHIVED', 'DELETED'"
            ")",
            name="event_type_valid",
        ),
        Index("ix_document_history_document_created", "document_id", "created_at"),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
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
    actor_user_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("profiles.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    event_type: Mapped[str] = mapped_column(String(40), nullable=False)
    summary: Mapped[str] = mapped_column(String(255), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now, server_default=func.now()
    )
