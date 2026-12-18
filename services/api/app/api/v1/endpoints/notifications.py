"""Phase 2 recipient-scoped notifications endpoints."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_app_settings, get_current_principal, get_db_session
from app.core.config import Settings
from app.core.security import AuthenticatedPrincipal
from app.schemas.care import (
    NotificationPreferenceResponse,
    NotificationPreferenceUpdateRequest,
    NotificationResponse,
    PaginatedItems,
    UnreadCountResponse,
)
from app.schemas.common import ApiEnvelope
from app.services import reminder_service
from app.services.health_service import build_api_meta

router = APIRouter(prefix="/notifications", tags=["notifications"])


@router.get("", response_model=ApiEnvelope[PaginatedItems[NotificationResponse]])
async def list_notifications(
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
    unread_only: bool = False,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> ApiEnvelope[PaginatedItems[NotificationResponse]]:
    """List neutral care notifications addressed to the authenticated user."""
    items, total = await reminder_service.list_my_notifications(
        session, principal, unread_only=unread_only, limit=limit, offset=offset
    )
    return ApiEnvelope(
        status="success",
        data=PaginatedItems(items=items, total=total, limit=limit, offset=offset),
        meta=build_api_meta(settings),
    )


@router.get("/unread-count", response_model=ApiEnvelope[UnreadCountResponse])
async def unread_notification_count(
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[UnreadCountResponse]:
    """Return unread notification count for the authenticated user."""
    data = await reminder_service.get_my_unread_count(session, principal)
    return ApiEnvelope(status="success", data=data, meta=build_api_meta(settings))


@router.post(
    "/{notification_id}/read",
    response_model=ApiEnvelope[NotificationResponse],
)
async def mark_notification_read(
    notification_id: UUID,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[NotificationResponse]:
    """Mark one notification read by its recipient."""
    data = await reminder_service.mark_notification_read(session, principal, notification_id)
    return ApiEnvelope(status="success", data=data, meta=build_api_meta(settings))


@router.post("/read-all", response_model=ApiEnvelope[UnreadCountResponse])
async def mark_all_notifications_read(
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[UnreadCountResponse]:
    """Mark all unread notifications for the authenticated user as read."""
    data = await reminder_service.mark_all_notifications_read(session, principal)
    return ApiEnvelope(status="success", data=data, meta=build_api_meta(settings))


@router.get("/preferences", response_model=ApiEnvelope[NotificationPreferenceResponse])
async def read_notification_preferences(
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[NotificationPreferenceResponse]:
    """Return the authenticated user's notification category and channel preferences."""
    data = await reminder_service.get_my_notification_preferences(session, principal)
    return ApiEnvelope(status="success", data=data, meta=build_api_meta(settings))


@router.patch("/preferences", response_model=ApiEnvelope[NotificationPreferenceResponse])
async def update_notification_preferences(
    payload: NotificationPreferenceUpdateRequest,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[NotificationPreferenceResponse]:
    """Update the authenticated user's notification category and channel preferences."""
    data = await reminder_service.update_my_notification_preferences(session, principal, payload)
    return ApiEnvelope(status="success", data=data, meta=build_api_meta(settings))
