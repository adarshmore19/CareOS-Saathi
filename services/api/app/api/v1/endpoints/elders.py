"""Elder profiles, relationships, and consent management endpoints."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import (
    get_app_settings,
    get_current_principal,
    get_db_session,
    get_email_delivery_service,
    get_rate_limiter,
    require_elder_access,
)
from app.core.config import Settings
from app.core.rate_limit import RateLimiter
from app.core.security import AuthenticatedPrincipal, ElderAccessContext, Permission
from app.schemas.common import ApiEnvelope
from app.schemas.identity import (
    CaretakerAssignmentResponse,
    ConsentRecordCreateRequest,
    ConsentRecordResponse,
    ElderProfileCreateRequest,
    ElderProfileResponse,
    ElderProfileUpdateRequest,
    ElderRelationshipsResponse,
    FamilyMembershipResponse,
    InvitationCreateRequest,
    InvitationResponse,
)
from app.services.email_service import EmailDeliveryService
from app.services.health_service import build_api_meta
from app.services.identity_service import (
    create_elder_profile,
    get_elder_profile_detail,
    grant_elder_consent,
    list_elder_consents,
    list_my_elders,
    revoke_elder_consent,
    update_elder_profile_detail,
)
from app.services.invitation_service import (
    approve_family_membership,
    create_invitation,
    list_elder_relationships,
    revoke_caretaker_assignment,
    revoke_family_membership,
)

router = APIRouter(prefix="/elders", tags=["elders"])


@router.get("", response_model=ApiEnvelope[list[ElderProfileResponse]])
async def list_authorized_elders(
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[list[ElderProfileResponse]]:
    """List elder profiles the authenticated user is authorized to access."""
    elders = await list_my_elders(session, principal)
    return ApiEnvelope(status="success", data=elders, meta=build_api_meta(settings))


@router.post(
    "",
    response_model=ApiEnvelope[ElderProfileResponse],
    status_code=status.HTTP_201_CREATED,
)
async def create_elder(
    payload: ElderProfileCreateRequest,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[ElderProfileResponse]:
    """Create a new elder profile (ELDER or FAMILY role only)."""
    elder = await create_elder_profile(session, principal, payload)
    return ApiEnvelope(status="success", data=elder, meta=build_api_meta(settings))


@router.get("/{elder_id}", response_model=ApiEnvelope[ElderProfileResponse])
async def read_elder(
    elder_id: UUID,
    _access: Annotated[ElderAccessContext, Depends(require_elder_access(Permission.VIEW_PROFILE))],
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[ElderProfileResponse]:
    """Read an authorized elder profile."""
    elder = await get_elder_profile_detail(session, principal, elder_id)
    return ApiEnvelope(status="success", data=elder, meta=build_api_meta(settings))


@router.patch("/{elder_id}", response_model=ApiEnvelope[ElderProfileResponse])
async def update_elder(
    elder_id: UUID,
    payload: ElderProfileUpdateRequest,
    _access: Annotated[ElderAccessContext, Depends(require_elder_access(Permission.EDIT_PROFILE))],
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[ElderProfileResponse]:
    """Update an authorized elder profile."""
    elder = await update_elder_profile_detail(session, principal, elder_id, payload)
    return ApiEnvelope(status="success", data=elder, meta=build_api_meta(settings))


@router.get("/{elder_id}/relationships", response_model=ApiEnvelope[ElderRelationshipsResponse])
async def read_elder_relationships(
    elder_id: UUID,
    _access: Annotated[ElderAccessContext, Depends(require_elder_access(Permission.VIEW_PROFILE))],
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[ElderRelationshipsResponse]:
    """List family memberships, caretaker assignments, and guardian invitations."""
    bundle = await list_elder_relationships(session, principal, elder_id)
    return ApiEnvelope(status="success", data=bundle, meta=build_api_meta(settings))


@router.post(
    "/{elder_id}/invitations",
    response_model=ApiEnvelope[InvitationResponse],
    status_code=status.HTTP_201_CREATED,
)
async def invite_collaborator(
    elder_id: UUID,
    payload: InvitationCreateRequest,
    _access: Annotated[ElderAccessContext, Depends(require_elder_access(Permission.MANAGE_FAMILY))],
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
    rate_limiter: Annotated[RateLimiter, Depends(get_rate_limiter)],
    email_service: Annotated[EmailDeliveryService, Depends(get_email_delivery_service)],
) -> ApiEnvelope[InvitationResponse]:
    """Create a hashed, expiring invitation for a family member or caretaker."""
    invitation = await create_invitation(
        session,
        principal,
        elder_id,
        payload,
        settings=settings,
        rate_limiter=rate_limiter,
        email_service=email_service,
    )
    return ApiEnvelope(status="success", data=invitation, meta=build_api_meta(settings))


@router.post(
    "/{elder_id}/family-memberships/{membership_id}/approve",
    response_model=ApiEnvelope[FamilyMembershipResponse],
)
async def approve_family_member(
    elder_id: UUID,
    membership_id: UUID,
    _access: Annotated[ElderAccessContext, Depends(require_elder_access(Permission.MANAGE_FAMILY))],
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[FamilyMembershipResponse]:
    """Approve a pending family connection request."""
    membership = await approve_family_membership(session, principal, elder_id, membership_id)
    return ApiEnvelope(status="success", data=membership, meta=build_api_meta(settings))


@router.post(
    "/{elder_id}/family-memberships/{membership_id}/revoke",
    response_model=ApiEnvelope[FamilyMembershipResponse],
)
async def revoke_family_member(
    elder_id: UUID,
    membership_id: UUID,
    _access: Annotated[ElderAccessContext, Depends(require_elder_access(Permission.MANAGE_FAMILY))],
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[FamilyMembershipResponse]:
    """Revoke a family member's access to the elder profile."""
    membership = await revoke_family_membership(session, principal, elder_id, membership_id)
    return ApiEnvelope(status="success", data=membership, meta=build_api_meta(settings))


@router.post(
    "/{elder_id}/caretaker-assignments/{assignment_id}/revoke",
    response_model=ApiEnvelope[CaretakerAssignmentResponse],
)
async def revoke_caretaker(
    elder_id: UUID,
    assignment_id: UUID,
    _access: Annotated[ElderAccessContext, Depends(require_elder_access(Permission.MANAGE_CARE))],
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[CaretakerAssignmentResponse]:
    """Revoke a caretaker assignment."""
    assignment = await revoke_caretaker_assignment(session, principal, elder_id, assignment_id)
    return ApiEnvelope(status="success", data=assignment, meta=build_api_meta(settings))


@router.get("/{elder_id}/consents", response_model=ApiEnvelope[list[ConsentRecordResponse]])
async def read_consents(
    elder_id: UUID,
    _access: Annotated[ElderAccessContext, Depends(require_elder_access(Permission.VIEW_PROFILE))],
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[list[ConsentRecordResponse]]:
    """List consent records for an elder."""
    records = await list_elder_consents(session, principal, elder_id)
    return ApiEnvelope(status="success", data=records, meta=build_api_meta(settings))


@router.post(
    "/{elder_id}/consents",
    response_model=ApiEnvelope[ConsentRecordResponse],
    status_code=status.HTTP_201_CREATED,
)
async def create_consent(
    elder_id: UUID,
    payload: ConsentRecordCreateRequest,
    _access: Annotated[ElderAccessContext, Depends(require_elder_access(Permission.MANAGE_FAMILY))],
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[ConsentRecordResponse]:
    """Grant a consent record for an elder."""
    record = await grant_elder_consent(session, principal, elder_id, payload)
    return ApiEnvelope(status="success", data=record, meta=build_api_meta(settings))


@router.post(
    "/{elder_id}/consents/{consent_id}/revoke",
    response_model=ApiEnvelope[ConsentRecordResponse],
)
async def revoke_consent(
    elder_id: UUID,
    consent_id: UUID,
    _access: Annotated[ElderAccessContext, Depends(require_elder_access(Permission.MANAGE_FAMILY))],
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[ConsentRecordResponse]:
    """Revoke an existing consent record."""
    record = await revoke_elder_consent(session, principal, elder_id, consent_id)
    return ApiEnvelope(status="success", data=record, meta=build_api_meta(settings))
