"""Module A document management, preview, OCR, and manual field verification endpoints."""

from datetime import date
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, Query, Response, UploadFile, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import (
    get_app_settings,
    get_current_principal,
    get_db_session,
    require_elder_access,
)
from app.core.config import Settings
from app.core.security import AuthenticatedPrincipal, ElderAccessContext, Permission
from app.schemas.common import ApiEnvelope
from app.schemas.documents import (
    DocumentDetailResponse,
    DocumentPreviewResponse,
    DocumentResponse,
    DocumentUpdateRequest,
    DocumentVerifyFieldsRequest,
)
from app.services import document_service
from app.services.health_service import build_api_meta

router = APIRouter(tags=["documents"])


@router.get(
    "/elders/{elder_id}/documents",
    response_model=ApiEnvelope[list[DocumentResponse]],
)
async def list_elder_documents(
    elder_id: UUID,
    _access: Annotated[
        ElderAccessContext, Depends(require_elder_access(Permission.VIEW_DOCUMENTS))
    ],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
    category: str | None = None,
    q: str | None = None,
    expiring_within_days: Annotated[int | None, Query(ge=0, le=3650)] = None,
    include_archived: bool = False,
) -> ApiEnvelope[list[DocumentResponse]]:
    """List authorized documents for an elder with search and expiry filters."""
    data = await document_service.list_documents(
        session,
        elder_id=elder_id,
        category=category,
        query=q,
        expiring_within_days=expiring_within_days,
        include_archived=include_archived,
    )
    return ApiEnvelope(status="success", data=data, meta=build_api_meta(settings))


@router.post(
    "/elders/{elder_id}/documents",
    response_model=ApiEnvelope[DocumentDetailResponse],
    status_code=status.HTTP_201_CREATED,
)
async def upload_elder_document(
    elder_id: UUID,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    _access: Annotated[
        ElderAccessContext, Depends(require_elder_access(Permission.MANAGE_DOCUMENTS))
    ],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
    file: Annotated[UploadFile, File(...)],
    title: Annotated[str, Form(...)],
    category: Annotated[str, Form(...)],
    description: Annotated[str | None, Form()] = None,
    issue_date: Annotated[date | None, Form()] = None,
    expiry_date: Annotated[date | None, Form()] = None,
    run_ocr: Annotated[bool, Form()] = True,
) -> ApiEnvelope[DocumentDetailResponse]:
    """Upload a private elder document, validate content, and extract OCR fields."""
    content = await file.read()
    data = await document_service.upload_document(
        session,
        settings=settings,
        elder_id=elder_id,
        actor_user_id=principal.user_id,
        title=title,
        category=category,
        description=description,
        issue_date=issue_date,
        expiry_date=expiry_date,
        file_name=file.filename or "document",
        declared_mime_type=file.content_type or "application/octet-stream",
        content=content,
        run_ocr=run_ocr,
    )
    return ApiEnvelope(status="success", data=data, meta=build_api_meta(settings))


@router.get(
    "/elders/{elder_id}/documents/{document_id}",
    response_model=ApiEnvelope[DocumentDetailResponse],
)
async def get_elder_document(
    elder_id: UUID,
    document_id: UUID,
    _access: Annotated[
        ElderAccessContext, Depends(require_elder_access(Permission.VIEW_DOCUMENTS))
    ],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[DocumentDetailResponse]:
    """Retrieve one document's metadata, OCR text, verified fields, and history."""
    data = await document_service.get_document_detail(
        session, elder_id=elder_id, document_id=document_id
    )
    return ApiEnvelope(status="success", data=data, meta=build_api_meta(settings))


@router.patch(
    "/elders/{elder_id}/documents/{document_id}",
    response_model=ApiEnvelope[DocumentDetailResponse],
)
async def patch_elder_document(
    elder_id: UUID,
    document_id: UUID,
    payload: DocumentUpdateRequest,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    _access: Annotated[
        ElderAccessContext, Depends(require_elder_access(Permission.MANAGE_DOCUMENTS))
    ],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[DocumentDetailResponse]:
    """Update document metadata or archive status."""
    data = await document_service.update_document_metadata(
        session,
        elder_id=elder_id,
        document_id=document_id,
        actor_user_id=principal.user_id,
        payload=payload,
    )
    return ApiEnvelope(status="success", data=data, meta=build_api_meta(settings))


@router.post(
    "/elders/{elder_id}/documents/{document_id}/ocr",
    response_model=ApiEnvelope[DocumentDetailResponse],
)
async def rerun_elder_document_ocr(
    elder_id: UUID,
    document_id: UUID,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    _access: Annotated[
        ElderAccessContext, Depends(require_elder_access(Permission.MANAGE_DOCUMENTS))
    ],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[DocumentDetailResponse]:
    """Re-run OCR extraction against stored document bytes."""
    data = await document_service.rerun_document_ocr(
        session,
        settings=settings,
        elder_id=elder_id,
        document_id=document_id,
        actor_user_id=principal.user_id,
    )
    return ApiEnvelope(status="success", data=data, meta=build_api_meta(settings))


@router.patch(
    "/elders/{elder_id}/documents/{document_id}/verify-fields",
    response_model=ApiEnvelope[DocumentDetailResponse],
)
async def verify_elder_document_fields(
    elder_id: UUID,
    document_id: UUID,
    payload: DocumentVerifyFieldsRequest,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    _access: Annotated[
        ElderAccessContext, Depends(require_elder_access(Permission.MANAGE_DOCUMENTS))
    ],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[DocumentDetailResponse]:
    """Save manually corrected structured fields without altering raw OCR text."""
    data = await document_service.verify_document_fields(
        session,
        elder_id=elder_id,
        document_id=document_id,
        actor_user_id=principal.user_id,
        payload=payload,
    )
    return ApiEnvelope(status="success", data=data, meta=build_api_meta(settings))


@router.get(
    "/elders/{elder_id}/documents/{document_id}/preview",
    response_model=ApiEnvelope[DocumentPreviewResponse],
)
async def get_document_preview_info(
    elder_id: UUID,
    document_id: UUID,
    _access: Annotated[
        ElderAccessContext, Depends(require_elder_access(Permission.VIEW_DOCUMENTS))
    ],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[DocumentPreviewResponse]:
    """Return preview metadata and safe content streaming URL for an authorized document."""
    doc, _ = await document_service.load_document_content(
        session, settings=settings, elder_id=elder_id, document_id=document_id
    )
    return ApiEnvelope(
        status="success",
        data=DocumentPreviewResponse(
            document_id=doc.id,
            file_name=doc.file_name,
            mime_type=doc.mime_type,
            preview_url=f"/api/v1/elders/{elder_id}/documents/{document_id}/content",
            expires_in_seconds=None,
        ),
        meta=build_api_meta(settings),
    )


@router.get("/elders/{elder_id}/documents/{document_id}/content")
async def download_elder_document_content(
    elder_id: UUID,
    document_id: UUID,
    _access: Annotated[
        ElderAccessContext, Depends(require_elder_access(Permission.VIEW_DOCUMENTS))
    ],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> Response:
    """Stream authorized document bytes with strict nosniff content headers."""
    doc, content = await document_service.load_document_content(
        session, settings=settings, elder_id=elder_id, document_id=document_id
    )
    return Response(
        content=content,
        media_type=doc.mime_type,
        headers={
            "Content-Disposition": f'inline; filename="{doc.file_name}"',
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "private, no-store",
        },
    )


@router.delete(
    "/elders/{elder_id}/documents/{document_id}",
    response_model=ApiEnvelope[dict[str, str]],
)
async def delete_elder_document(
    elder_id: UUID,
    document_id: UUID,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    _access: Annotated[
        ElderAccessContext, Depends(require_elder_access(Permission.MANAGE_DOCUMENTS))
    ],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[dict[str, str]]:
    """Delete an authorized document record and stored file."""
    await document_service.delete_document_record(
        session,
        settings=settings,
        elder_id=elder_id,
        document_id=document_id,
        actor_user_id=principal.user_id,
    )
    return ApiEnvelope(
        status="success",
        data={"deleted": str(document_id)},
        meta=build_api_meta(settings),
    )
