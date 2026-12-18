"""Pydantic v2 schemas for Module A document management, OCR results, and verification."""

from datetime import date, datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import Field

from app.schemas.common import BaseSchema

DocumentCategory = Literal[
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
]
OcrStatus = Literal["PENDING", "PROCESSING", "COMPLETED", "FAILED", "UNSUPPORTED"]
DocumentEventType = Literal[
    "UPLOADED",
    "METADATA_UPDATED",
    "OCR_PROCESSED",
    "OCR_FAILED",
    "FIELDS_CORRECTED",
    "ARCHIVED",
    "DELETED",
]


class DocumentHistoryResponse(BaseSchema):
    """Non-PHI document lifecycle event."""

    id: UUID
    document_id: UUID
    elder_id: UUID
    actor_user_id: UUID
    event_type: DocumentEventType
    summary: str
    created_at: datetime


class DocumentResponse(BaseSchema):
    """Authorized document metadata and OCR summary."""

    id: UUID
    elder_id: UUID
    uploaded_by_user_id: UUID
    title: str
    category: DocumentCategory
    description: str | None = None
    file_name: str
    mime_type: str
    file_size_bytes: int
    storage_bucket: str
    issue_date: date | None = None
    expiry_date: date | None = None
    ocr_status: OcrStatus
    ocr_provider: str | None = None
    ocr_raw_text: str | None = None
    ocr_extracted_fields: dict[str, Any] = Field(default_factory=dict)
    verified_fields: dict[str, Any] = Field(default_factory=dict)
    is_verified_by_user: bool
    verified_by_user_id: UUID | None = None
    verified_at: datetime | None = None
    ocr_error: str | None = None
    is_archived: bool
    is_expiring_soon: bool = False
    is_expired: bool = False
    created_at: datetime
    updated_at: datetime


class DocumentDetailResponse(DocumentResponse):
    """Document detail including modification history and content preview URL."""

    history: list[DocumentHistoryResponse] = Field(default_factory=list)
    preview_url: str


class DocumentUpdateRequest(BaseSchema):
    """Partial metadata update for an existing document."""

    title: str | None = Field(default=None, min_length=1, max_length=200)
    category: DocumentCategory | None = None
    description: str | None = Field(default=None, max_length=2000)
    issue_date: date | None = None
    expiry_date: date | None = None
    is_archived: bool | None = None


class DocumentVerifyFieldsRequest(BaseSchema):
    """Manual correction and confirmation of OCR-extracted structured fields."""

    verified_fields: dict[str, Any] = Field(default_factory=dict)
    mark_verified: bool = True
    notes: str | None = Field(default=None, max_length=300)


class DocumentPreviewResponse(BaseSchema):
    """Preview/download metadata for an authorized document."""

    document_id: UUID
    file_name: str
    mime_type: str
    preview_url: str
    expires_in_seconds: int | None = None
