"""Module D guided benefit application lifecycle endpoints."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, status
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
from app.schemas.schemes import (
    ApplicationCreateRequest,
    ApplicationResponse,
    ApplicationUpdateRequest,
    AttachApplicationDocumentRequest,
)
from app.services import scheme_service
from app.services.health_service import build_api_meta

router = APIRouter(tags=["applications"])


@router.get(
    "/elders/{elder_id}/applications",
    response_model=ApiEnvelope[list[ApplicationResponse]],
)
async def list_elder_applications(
    elder_id: UUID,
    _access: Annotated[ElderAccessContext, Depends(require_elder_access(Permission.VIEW_CARE))],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[list[ApplicationResponse]]:
    """List guided benefit applications tracked for an authorized elder."""
    data = await scheme_service.list_applications(session, elder_id=elder_id)
    return ApiEnvelope(status="success", data=data, meta=build_api_meta(settings))


@router.post(
    "/elders/{elder_id}/applications",
    response_model=ApiEnvelope[ApplicationResponse],
    status_code=status.HTTP_201_CREATED,
)
async def create_elder_application(
    elder_id: UUID,
    payload: ApplicationCreateRequest,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    _access: Annotated[
        ElderAccessContext, Depends(require_elder_access(Permission.MANAGE_APPLICATIONS))
    ],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[ApplicationResponse]:
    """Create a new guided draft benefit application for an authorized elder."""
    data = await scheme_service.create_application(
        session, elder_id=elder_id, actor_user_id=principal.user_id, payload=payload
    )
    return ApiEnvelope(status="success", data=data, meta=build_api_meta(settings))


@router.get(
    "/elders/{elder_id}/applications/{application_id}",
    response_model=ApiEnvelope[ApplicationResponse],
)
async def get_elder_application(
    elder_id: UUID,
    application_id: UUID,
    _access: Annotated[ElderAccessContext, Depends(require_elder_access(Permission.VIEW_CARE))],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[ApplicationResponse]:
    """Retrieve one guided application with attached documents and audit status history."""
    data = await scheme_service.get_application_detail(
        session, elder_id=elder_id, application_id=application_id
    )
    return ApiEnvelope(status="success", data=data, meta=build_api_meta(settings))


@router.patch(
    "/elders/{elder_id}/applications/{application_id}",
    response_model=ApiEnvelope[ApplicationResponse],
)
async def update_elder_application(
    elder_id: UUID,
    application_id: UUID,
    payload: ApplicationUpdateRequest,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    _access: Annotated[
        ElderAccessContext, Depends(require_elder_access(Permission.MANAGE_APPLICATIONS))
    ],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[ApplicationResponse]:
    """Update draft details, external submission reference, or status transition."""
    data = await scheme_service.update_application(
        session,
        elder_id=elder_id,
        application_id=application_id,
        actor_user_id=principal.user_id,
        payload=payload,
    )
    return ApiEnvelope(status="success", data=data, meta=build_api_meta(settings))


@router.post(
    "/elders/{elder_id}/applications/{application_id}/documents",
    response_model=ApiEnvelope[ApplicationResponse],
    status_code=status.HTTP_201_CREATED,
)
async def attach_elder_document_to_application(
    elder_id: UUID,
    application_id: UUID,
    payload: AttachApplicationDocumentRequest,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    _access: Annotated[
        ElderAccessContext, Depends(require_elder_access(Permission.MANAGE_APPLICATIONS))
    ],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[ApplicationResponse]:
    """Attach an existing authorized elder vault document to an application."""
    data = await scheme_service.attach_document_to_application(
        session,
        elder_id=elder_id,
        application_id=application_id,
        actor_user_id=principal.user_id,
        payload=payload,
    )
    return ApiEnvelope(status="success", data=data, meta=build_api_meta(settings))
