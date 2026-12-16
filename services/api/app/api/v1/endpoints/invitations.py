"""Invitation acceptance, revocation, and family connection request endpoints."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import (
    get_app_settings,
    get_current_principal,
    get_db_session,
    get_rate_limiter,
)
from app.core.config import Settings
from app.core.rate_limit import RateLimiter
from app.core.security import AuthenticatedPrincipal
from app.schemas.common import ApiEnvelope
from app.schemas.identity import (
    FamilyConnectionRequestCreate,
    InvitationAcceptRequest,
    InvitationResponse,
)
from app.services.health_service import build_api_meta
from app.services.invitation_service import (
    accept_invitation,
    request_family_connection,
    revoke_invitation,
)

router = APIRouter(prefix="/invitations", tags=["invitations"])


@router.post("/accept", response_model=ApiEnvelope[InvitationResponse])
async def accept_invite(
    payload: InvitationAcceptRequest,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
    rate_limiter: Annotated[RateLimiter, Depends(get_rate_limiter)],
) -> ApiEnvelope[InvitationResponse]:
    """Accept a valid single-use invitation token."""
    invitation = await accept_invitation(
        session,
        principal,
        payload,
        settings=settings,
        rate_limiter=rate_limiter,
    )
    return ApiEnvelope(status="success", data=invitation, meta=build_api_meta(settings))


@router.post("/{invitation_id}/revoke", response_model=ApiEnvelope[InvitationResponse])
async def revoke_invite(
    invitation_id: UUID,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[InvitationResponse]:
    """Revoke a pending invitation."""
    invitation = await revoke_invitation(session, principal, invitation_id)
    return ApiEnvelope(status="success", data=invitation, meta=build_api_meta(settings))


@router.post(
    "/family-requests",
    response_model=ApiEnvelope[dict[str, str]],
    status_code=status.HTTP_202_ACCEPTED,
)
async def create_family_connection_request(
    payload: FamilyConnectionRequestCreate,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
    rate_limiter: Annotated[RateLimiter, Depends(get_rate_limiter)],
) -> ApiEnvelope[dict[str, str]]:
    """Submit a non-enumerating family connection request for an elder account."""
    result = await request_family_connection(
        session,
        principal,
        payload,
        settings=settings,
        rate_limiter=rate_limiter,
    )
    return ApiEnvelope(status="success", data=result, meta=build_api_meta(settings))
