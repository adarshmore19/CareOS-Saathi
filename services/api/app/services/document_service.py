"""Business logic for Module A document storage, OCR processing, verification, and expiry alerts."""

from datetime import UTC, date, datetime, time, timedelta
from uuid import UUID, uuid4

import structlog
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.exceptions import AppError
from app.models.documents import DocumentHistory, ElderDocument
from app.repositories.care_repo import CareRepository
from app.repositories.document_repo import DocumentRepository
from app.repositories.identity_repo import IdentityRepository
from app.schemas.documents import (
    DocumentDetailResponse,
    DocumentHistoryResponse,
    DocumentResponse,
    DocumentUpdateRequest,
    DocumentVerifyFieldsRequest,
)
from app.services.ocr_service import OcrProvider, build_ocr_provider
from app.services.storage_service import (
    DocumentStorageBackend,
    build_storage_backend,
    build_storage_object_path,
    sanitize_filename,
    validate_upload_bytes,
)

logger = structlog.get_logger(__name__)

EXPIRY_WARNING_DAYS = 30
VALID_DOCUMENT_CATEGORIES = frozenset(
    {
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
    }
)


def _as_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value.astimezone(UTC)


def _expiry_flags(expiry_date: date | None) -> tuple[bool, bool]:
    if expiry_date is None:
        return False, False
    today = date.today()
    is_expired = expiry_date < today
    is_expiring_soon = today <= expiry_date <= today + timedelta(days=EXPIRY_WARNING_DAYS)
    return is_expiring_soon, is_expired


def to_document_response(doc: ElderDocument) -> DocumentResponse:
    """Serialize document ORM row."""
    expiring_soon, expired = _expiry_flags(doc.expiry_date)
    return DocumentResponse(
        id=doc.id,
        elder_id=doc.elder_id,
        uploaded_by_user_id=doc.uploaded_by_user_id,
        title=doc.title,
        category=doc.category,  # type: ignore[arg-type]
        description=doc.description,
        file_name=doc.file_name,
        mime_type=doc.mime_type,
        file_size_bytes=doc.file_size_bytes,
        storage_bucket=doc.storage_bucket,
        issue_date=doc.issue_date,
        expiry_date=doc.expiry_date,
        ocr_status=doc.ocr_status,  # type: ignore[arg-type]
        ocr_provider=doc.ocr_provider,
        ocr_raw_text=doc.ocr_raw_text,
        ocr_extracted_fields=doc.ocr_extracted_fields or {},
        verified_fields=doc.verified_fields or {},
        is_verified_by_user=doc.is_verified_by_user,
        verified_by_user_id=doc.verified_by_user_id,
        verified_at=_as_utc(doc.verified_at) if doc.verified_at else None,
        ocr_error=doc.ocr_error,
        is_archived=doc.is_archived,
        is_expiring_soon=expiring_soon,
        is_expired=expired,
        created_at=_as_utc(doc.created_at),
        updated_at=_as_utc(doc.updated_at),
    )


def to_history_response(event: DocumentHistory) -> DocumentHistoryResponse:
    """Serialize DocumentHistory ORM row."""
    return DocumentHistoryResponse(
        id=event.id,
        document_id=event.document_id,
        elder_id=event.elder_id,
        actor_user_id=event.actor_user_id,
        event_type=event.event_type,  # type: ignore[arg-type]
        summary=event.summary,
        created_at=_as_utc(event.created_at),
    )


async def _ensure_expiry_reminder_if_needed(
    session: AsyncSession,
    doc: ElderDocument,
) -> None:
    if doc.expiry_date is None or doc.is_archived:
        return
    remind_date = doc.expiry_date - timedelta(days=7)
    today = date.today()
    scheduled_date = max(today, remind_date)
    if scheduled_date > today + timedelta(days=365):
        return
    scheduled_for = datetime.combine(scheduled_date, time(9, 0), tzinfo=UTC)
    idempotency_key = f"doc-expiry:{doc.id}:{doc.expiry_date.isoformat()}"
    care_repo = CareRepository(session)
    existing = await care_repo.get_reminder_by_idempotency_key(idempotency_key)
    if existing is None:
        await care_repo.create_reminder(
            elder_id=doc.elder_id,
            reminder_type="DOCUMENT_EXPIRY",
            related_resource_type="DOCUMENT",
            related_resource_id=doc.id,
            scheduled_for=scheduled_for,
            timezone="UTC",
            status="PENDING",
            delivery_channel="IN_APP",
            attempts=0,
            idempotency_key=idempotency_key,
        )


async def list_documents(
    session: AsyncSession,
    *,
    elder_id: UUID,
    category: str | None = None,
    query: str | None = None,
    expiring_within_days: int | None = None,
    include_archived: bool = False,
) -> list[DocumentResponse]:
    """List authorized documents for an elder with optional filters."""
    if category and category not in VALID_DOCUMENT_CATEGORIES:
        raise AppError("INVALID_CATEGORY", "Unsupported document category filter.", 422)
    repo = DocumentRepository(session)
    docs = await repo.list_elder_documents(
        elder_id,
        category=category,
        query=query,
        expiring_within_days=expiring_within_days,
        include_archived=include_archived,
    )
    return [to_document_response(doc) for doc in docs]


async def get_document_detail(
    session: AsyncSession,
    *,
    elder_id: UUID,
    document_id: UUID,
) -> DocumentDetailResponse:
    """Return authorized document details with modification history."""
    repo = DocumentRepository(session)
    doc = await repo.get_document(elder_id, document_id)
    if doc is None:
        raise AppError("DOCUMENT_NOT_FOUND", "Document was not found for this elder.", 404)
    history = await repo.list_history(elder_id, document_id)
    base = to_document_response(doc)
    return DocumentDetailResponse(
        **base.model_dump(),
        history=[to_history_response(item) for item in history],
        preview_url=f"/api/v1/elders/{elder_id}/documents/{document_id}/content",
    )


async def upload_document(
    session: AsyncSession,
    *,
    settings: Settings,
    elder_id: UUID,
    actor_user_id: UUID,
    title: str,
    category: str,
    description: str | None,
    issue_date: date | None,
    expiry_date: date | None,
    file_name: str,
    declared_mime_type: str,
    content: bytes,
    run_ocr: bool = True,
    storage: DocumentStorageBackend | None = None,
    ocr_provider: OcrProvider | None = None,
) -> DocumentDetailResponse:
    """Validate, store, index, and optionally OCR-process a newly uploaded elder document."""
    if category not in VALID_DOCUMENT_CATEGORIES:
        raise AppError("INVALID_CATEGORY", "Unsupported document category.", 422)
    if issue_date and expiry_date and expiry_date < issue_date:
        raise AppError("INVALID_DATE_RANGE", "Expiry date cannot precede issue date.", 422)

    cleaned_title = title.strip()
    if not cleaned_title:
        raise AppError("INVALID_TITLE", "Document title is required.", 422)

    mime_type, sha256_hex = validate_upload_bytes(
        content=content,
        declared_mime_type=declared_mime_type,
        max_bytes=settings.document_max_bytes,
    )
    safe_name = sanitize_filename(file_name, mime_type)
    doc_id = uuid4()
    bucket = "elder-documents"
    object_path = build_storage_object_path(elder_id, doc_id, safe_name)

    backend = storage or build_storage_backend(settings)
    await backend.put_bytes(
        bucket=bucket, object_path=object_path, data=content, mime_type=mime_type
    )

    repo = DocumentRepository(session)
    doc = ElderDocument(
        id=doc_id,
        elder_id=elder_id,
        uploaded_by_user_id=actor_user_id,
        title=cleaned_title,
        category=category,
        description=description.strip() if description and description.strip() else None,
        file_name=safe_name,
        mime_type=mime_type,
        file_size_bytes=len(content),
        storage_bucket=bucket,
        storage_path=object_path,
        sha256_checksum=sha256_hex,
        issue_date=issue_date,
        expiry_date=expiry_date,
        ocr_status="PENDING",
        ocr_extracted_fields={},
        verified_fields={},
        is_verified_by_user=False,
        is_archived=False,
    )
    await repo.add_document(doc)
    await repo.add_history_event(
        DocumentHistory(
            document_id=doc.id,
            elder_id=elder_id,
            actor_user_id=actor_user_id,
            event_type="UPLOADED",
            summary=f"Document uploaded under category {category}.",
        )
    )

    if run_ocr:
        provider = ocr_provider or build_ocr_provider(settings)
        ocr_res = await provider.extract(
            file_bytes=content,
            mime_type=mime_type,
            category=category,
        )
        doc.ocr_status = ocr_res.status
        doc.ocr_provider = ocr_res.provider
        doc.ocr_raw_text = ocr_res.raw_text
        doc.ocr_extracted_fields = ocr_res.extracted_fields
        doc.ocr_error = ocr_res.error_message
        await repo.add_history_event(
            DocumentHistory(
                document_id=doc.id,
                elder_id=elder_id,
                actor_user_id=actor_user_id,
                event_type="OCR_PROCESSED" if ocr_res.status == "COMPLETED" else "OCR_FAILED",
                summary=f"OCR status: {ocr_res.status} via {ocr_res.provider}.",
            )
        )

    await _ensure_expiry_reminder_if_needed(session, doc)
    await IdentityRepository(session).append_audit_log(
        actor_user_id=actor_user_id,
        action="document.uploaded",
        resource_type="document",
        resource_id=doc.id,
        metadata={"elder_id": str(elder_id), "category": category, "ocr_status": doc.ocr_status},
    )
    await session.commit()
    logger.info(
        "document_uploaded", document_id=str(doc.id), category=category, ocr_status=doc.ocr_status
    )
    return await get_document_detail(session, elder_id=elder_id, document_id=doc.id)


async def rerun_document_ocr(
    session: AsyncSession,
    *,
    settings: Settings,
    elder_id: UUID,
    document_id: UUID,
    actor_user_id: UUID,
    storage: DocumentStorageBackend | None = None,
    ocr_provider: OcrProvider | None = None,
) -> DocumentDetailResponse:
    """Re-run OCR extraction from stored document bytes without altering user verified fields."""
    repo = DocumentRepository(session)
    doc = await repo.get_document(elder_id, document_id)
    if doc is None:
        raise AppError("DOCUMENT_NOT_FOUND", "Document was not found for this elder.", 404)

    backend = storage or build_storage_backend(settings)
    content = await backend.get_bytes(bucket=doc.storage_bucket, object_path=doc.storage_path)
    provider = ocr_provider or build_ocr_provider(settings)
    ocr_res = await provider.extract(
        file_bytes=content,
        mime_type=doc.mime_type,
        category=doc.category,
    )
    doc.ocr_status = ocr_res.status
    doc.ocr_provider = ocr_res.provider
    doc.ocr_raw_text = ocr_res.raw_text
    doc.ocr_extracted_fields = ocr_res.extracted_fields
    doc.ocr_error = ocr_res.error_message

    await repo.add_history_event(
        DocumentHistory(
            document_id=doc.id,
            elder_id=elder_id,
            actor_user_id=actor_user_id,
            event_type="OCR_PROCESSED" if ocr_res.status == "COMPLETED" else "OCR_FAILED",
            summary=f"OCR re-run completed with status {ocr_res.status}.",
        )
    )
    await session.commit()
    await session.refresh(doc)
    return await get_document_detail(session, elder_id=elder_id, document_id=doc.id)


async def update_document_metadata(
    session: AsyncSession,
    *,
    elder_id: UUID,
    document_id: UUID,
    actor_user_id: UUID,
    payload: DocumentUpdateRequest,
) -> DocumentDetailResponse:
    """Update document metadata while preserving original raw OCR text."""
    repo = DocumentRepository(session)
    doc = await repo.get_document(elder_id, document_id)
    if doc is None:
        raise AppError("DOCUMENT_NOT_FOUND", "Document was not found for this elder.", 404)

    if payload.title is not None:
        doc.title = payload.title.strip()
    if payload.category is not None:
        doc.category = payload.category
    if payload.description is not None:
        doc.description = payload.description.strip() or None
    if payload.issue_date is not None:
        doc.issue_date = payload.issue_date
    if payload.expiry_date is not None:
        doc.expiry_date = payload.expiry_date
    if doc.issue_date and doc.expiry_date and doc.expiry_date < doc.issue_date:
        raise AppError("INVALID_DATE_RANGE", "Expiry date cannot precede issue date.", 422)
    if payload.is_archived is not None:
        doc.is_archived = payload.is_archived

    await repo.add_history_event(
        DocumentHistory(
            document_id=doc.id,
            elder_id=elder_id,
            actor_user_id=actor_user_id,
            event_type="ARCHIVED" if payload.is_archived else "METADATA_UPDATED",
            summary="Document metadata updated.",
        )
    )
    await _ensure_expiry_reminder_if_needed(session, doc)
    await IdentityRepository(session).append_audit_log(
        actor_user_id=actor_user_id,
        action="document.updated",
        resource_type="document",
        resource_id=doc.id,
        metadata={"elder_id": str(elder_id), "category": doc.category},
    )
    await session.commit()
    await session.refresh(doc)
    return await get_document_detail(session, elder_id=elder_id, document_id=doc.id)


async def verify_document_fields(
    session: AsyncSession,
    *,
    elder_id: UUID,
    document_id: UUID,
    actor_user_id: UUID,
    payload: DocumentVerifyFieldsRequest,
) -> DocumentDetailResponse:
    """Save manually reviewed/corrected document fields while keeping ocr_raw_text intact."""
    repo = DocumentRepository(session)
    doc = await repo.get_document(elder_id, document_id)
    if doc is None:
        raise AppError("DOCUMENT_NOT_FOUND", "Document was not found for this elder.", 404)

    doc.verified_fields = dict(payload.verified_fields)
    doc.is_verified_by_user = payload.mark_verified
    doc.verified_by_user_id = actor_user_id if payload.mark_verified else None
    doc.verified_at = datetime.now(UTC) if payload.mark_verified else None

    await repo.add_history_event(
        DocumentHistory(
            document_id=doc.id,
            elder_id=elder_id,
            actor_user_id=actor_user_id,
            event_type="FIELDS_CORRECTED",
            summary=(
                "Extracted fields manually reviewed and confirmed."
                if payload.mark_verified
                else "Extracted field draft saved for review."
            ),
        )
    )
    await IdentityRepository(session).append_audit_log(
        actor_user_id=actor_user_id,
        action="document.fields_verified",
        resource_type="document",
        resource_id=doc.id,
        metadata={"elder_id": str(elder_id), "verified": payload.mark_verified},
    )
    await session.commit()
    await session.refresh(doc)
    return await get_document_detail(session, elder_id=elder_id, document_id=doc.id)


async def load_document_content(
    session: AsyncSession,
    *,
    settings: Settings,
    elder_id: UUID,
    document_id: UUID,
    storage: DocumentStorageBackend | None = None,
) -> tuple[ElderDocument, bytes]:
    """Read authorized binary content for inline preview/download."""
    repo = DocumentRepository(session)
    doc = await repo.get_document(elder_id, document_id)
    if doc is None:
        raise AppError("DOCUMENT_NOT_FOUND", "Document was not found for this elder.", 404)
    backend = storage or build_storage_backend(settings)
    content = await backend.get_bytes(bucket=doc.storage_bucket, object_path=doc.storage_path)
    return doc, content


async def delete_document_record(
    session: AsyncSession,
    *,
    settings: Settings,
    elder_id: UUID,
    document_id: UUID,
    actor_user_id: UUID,
    storage: DocumentStorageBackend | None = None,
) -> None:
    """Delete an authorized document metadata row and underlying stored object."""
    repo = DocumentRepository(session)
    doc = await repo.get_document(elder_id, document_id)
    if doc is None:
        raise AppError("DOCUMENT_NOT_FOUND", "Document was not found for this elder.", 404)

    bucket = doc.storage_bucket
    path = doc.storage_path
    await repo.delete_document(doc)
    await IdentityRepository(session).append_audit_log(
        actor_user_id=actor_user_id,
        action="document.deleted",
        resource_type="document",
        resource_id=document_id,
        metadata={"elder_id": str(elder_id)},
    )
    await session.commit()

    backend = storage or build_storage_backend(settings)
    await backend.delete_object(bucket=bucket, object_path=path)
