"""Invitation creation, single-use acceptance, connection requests, and revocation."""

from datetime import UTC, datetime, timedelta
from uuid import UUID

from sqlalchemy import update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.exceptions import AppError
from app.core.rate_limit import RateLimiter
from app.core.security import (
    AuthenticatedPrincipal,
    Permission,
    generate_invitation_token,
    hash_invitation_token,
)
from app.models.identity import CaretakerAssignment, FamilyMembership, Invitation
from app.repositories.identity_repo import IdentityRepository
from app.schemas.identity import (
    CaretakerAssignmentResponse,
    ElderRelationshipsResponse,
    FamilyConnectionRequestCreate,
    FamilyMembershipResponse,
    InvitationAcceptRequest,
    InvitationCreateRequest,
    InvitationResponse,
)
from app.services.authorization_service import require_elder_permission
from app.services.email_service import EmailDeliveryService


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=UTC)
    return dt


def _to_invitation_response(
    inv: Invitation, *, dev_preview_token: str | None = None
) -> InvitationResponse:
    return InvitationResponse(
        id=inv.id,
        elder_id=inv.elder_id,
        invited_by_user_id=inv.invited_by_user_id,
        invitee_email=inv.invitee_email,
        intended_role=inv.intended_role,  # type: ignore[arg-type]
        relationship=inv.relationship_label,
        permission_level=inv.permission_level,
        expires_at=inv.expires_at,
        accepted_at=inv.accepted_at,
        revoked_at=inv.revoked_at,
        created_at=inv.created_at,
        dev_preview_token=dev_preview_token,
    )


def _to_family_response(m: FamilyMembership) -> FamilyMembershipResponse:
    return FamilyMembershipResponse(
        id=m.id,
        elder_id=m.elder_id,
        family_user_id=m.family_user_id,
        family_full_name=m.family_user.full_name if m.family_user else None,
        family_email=m.family_user.email if m.family_user else None,
        relationship=m.relationship_label,
        permission_level=m.permission_level,  # type: ignore[arg-type]
        status=m.status,  # type: ignore[arg-type]
        created_at=m.created_at,
        updated_at=m.updated_at,
    )


def _to_caretaker_response(a: CaretakerAssignment) -> CaretakerAssignmentResponse:
    return CaretakerAssignmentResponse(
        id=a.id,
        elder_id=a.elder_id,
        caretaker_user_id=a.caretaker_user_id,
        caretaker_full_name=a.caretaker_user.full_name if a.caretaker_user else None,
        caretaker_email=a.caretaker_user.email if a.caretaker_user else None,
        permission_level=a.permission_level,  # type: ignore[arg-type]
        status=a.status,  # type: ignore[arg-type]
        assigned_at=a.assigned_at,
        revoked_at=a.revoked_at,
    )


async def list_elder_relationships(
    session: AsyncSession,
    principal: AuthenticatedPrincipal,
    elder_id: UUID,
) -> ElderRelationshipsResponse:
    """List family memberships, caretaker assignments, and (if guardian) invitations."""
    repo = IdentityRepository(session)
    access = await require_elder_permission(
        repo, user_id=principal.user_id, elder_id=elder_id, permission=Permission.VIEW_PROFILE
    )
    family_rows = await repo.list_family_memberships(elder_id)
    caretaker_rows = await repo.list_caretaker_assignments(elder_id)
    invitation_rows = (
        await repo.list_invitations_for_elder(elder_id)
        if Permission.MANAGE_FAMILY in access.permissions
        else []
    )

    return ElderRelationshipsResponse(
        elder_id=elder_id,
        family_memberships=[_to_family_response(m) for m in family_rows],
        caretaker_assignments=[_to_caretaker_response(a) for a in caretaker_rows],
        invitations=[_to_invitation_response(i) for i in invitation_rows],
    )


async def create_invitation(
    session: AsyncSession,
    principal: AuthenticatedPrincipal,
    elder_id: UUID,
    payload: InvitationCreateRequest,
    *,
    settings: Settings,
    rate_limiter: RateLimiter,
    email_service: EmailDeliveryService,
) -> InvitationResponse:
    """Create a single-use hashed invitation for a FAMILY or CARETAKER collaborator."""
    await rate_limiter.enforce(
        f"invite:create:{principal.user_id}",
        settings.invitation_rate_limit_max,
        settings.invitation_rate_limit_window_seconds,
    )

    repo = IdentityRepository(session)
    await require_elder_permission(
        repo, user_id=principal.user_id, elder_id=elder_id, permission=Permission.MANAGE_FAMILY
    )

    raw_token, token_hash = generate_invitation_token()
    now = datetime.now(UTC)
    expires_at = now + timedelta(hours=settings.invitation_expiry_hours)
    normalized_email = str(payload.invitee_email).strip().lower()

    invitation = await repo.create_invitation(
        elder_id=elder_id,
        invited_by_user_id=principal.user_id,
        invitee_email=normalized_email,
        intended_role=payload.intended_role,
        relationship_label=payload.relationship.strip() if payload.relationship else None,
        permission_level=payload.permission_level,
        token_hash=token_hash,
        expires_at=expires_at,
        created_at=now,
    )
    await repo.append_audit_log(
        actor_user_id=principal.user_id,
        action="INVITATION_CREATED",
        resource_type="invitation",
        resource_id=invitation.id,
        metadata={"elder_id": str(elder_id), "intended_role": payload.intended_role},
    )
    await session.commit()
    await session.refresh(invitation)

    preview_token = await email_service.send_invitation_email(
        invitation_id=str(invitation.id),
        recipient_email=normalized_email,
        intended_role=payload.intended_role,
        raw_token=raw_token,
    )
    return _to_invitation_response(invitation, dev_preview_token=preview_token)


async def accept_invitation(
    session: AsyncSession,
    principal: AuthenticatedPrincipal,
    payload: InvitationAcceptRequest,
    *,
    settings: Settings,
    rate_limiter: RateLimiter,
) -> InvitationResponse:
    """Accept a valid, unexpired, unrevoked single-use invitation for the signed-in email."""
    await rate_limiter.enforce(
        f"invite:accept:{principal.user_id}",
        settings.invitation_rate_limit_max,
        settings.invitation_rate_limit_window_seconds,
    )

    if not principal.email:
        raise AppError("FORBIDDEN", "Authenticated account email is required.", 403)

    repo = IdentityRepository(session)
    profile = await repo.get_profile(principal.user_id)
    if profile is None:
        raise AppError(
            "PROFILE_NOT_FOUND",
            "Complete account onboarding before accepting an invitation.",
            404,
        )

    token_hash = hash_invitation_token(payload.token.strip())
    invitation = await repo.get_invitation_by_token_hash(token_hash)
    if invitation is None:
        raise AppError("INVALID_INVITATION", "Invitation token is invalid.", 400)

    now = datetime.now(UTC)
    if invitation.revoked_at is not None:
        raise AppError("INVITATION_REVOKED", "This invitation has been revoked.", 400)
    if invitation.accepted_at is not None:
        raise AppError("INVITATION_ALREADY_USED", "This invitation has already been accepted.", 400)
    if _ensure_utc(invitation.expires_at) <= now:
        raise AppError("INVITATION_EXPIRED", "This invitation has expired.", 400)
    if invitation.invitee_email.lower() != principal.email.lower():
        raise AppError(
            "FORBIDDEN",
            "This invitation was issued to a different email address.",
            403,
        )

    # Atomic single-use claim prevents concurrent replay TOCTOU races.
    claim_stmt = (
        update(Invitation)
        .where(
            Invitation.id == invitation.id,
            Invitation.accepted_at.is_(None),
            Invitation.revoked_at.is_(None),
            Invitation.expires_at > now,
        )
        .values(accepted_at=now)
        .execution_options(synchronize_session=False)
    )
    claim_result = await session.execute(claim_stmt)
    if claim_result.rowcount != 1:
        await session.rollback()
        raise AppError(
            "INVITATION_ALREADY_USED",
            "This invitation is no longer available for acceptance.",
            400,
        )
    await session.refresh(invitation)

    await repo.ensure_role(principal.user_id, invitation.intended_role)

    if invitation.intended_role == "FAMILY":
        existing_family = await repo.get_family_membership(invitation.elder_id, principal.user_id)
        if existing_family is None:
            session.add(
                FamilyMembership(
                    elder_id=invitation.elder_id,
                    family_user_id=principal.user_id,
                    relationship_label=invitation.relationship_label or "family",
                    permission_level=invitation.permission_level,
                    status="ACTIVE",
                )
            )
        else:
            existing_family.status = "ACTIVE"
            existing_family.permission_level = invitation.permission_level
            if invitation.relationship_label:
                existing_family.relationship_label = invitation.relationship_label
        consent_type = "FAMILY_CARE_COORDINATION"
    else:
        existing_caretaker = await repo.get_caretaker_assignment(
            invitation.elder_id, principal.user_id
        )
        if existing_caretaker is None:
            session.add(
                CaretakerAssignment(
                    elder_id=invitation.elder_id,
                    caretaker_user_id=principal.user_id,
                    permission_level=invitation.permission_level,
                    status="ACTIVE",
                    assigned_at=now,
                )
            )
        else:
            existing_caretaker.status = "ACTIVE"
            existing_caretaker.permission_level = invitation.permission_level
            existing_caretaker.revoked_at = None
            existing_caretaker.assigned_at = now
        consent_type = "CARETAKER_ACCESS"

    await repo.create_consent(
        elder_id=invitation.elder_id,
        granted_by_user_id=invitation.invited_by_user_id,
        consent_type=consent_type,
    )
    await repo.append_audit_log(
        actor_user_id=principal.user_id,
        action="INVITATION_ACCEPTED",
        resource_type="invitation",
        resource_id=invitation.id,
        metadata={
            "elder_id": str(invitation.elder_id),
            "intended_role": invitation.intended_role,
        },
    )
    await session.commit()
    await session.refresh(invitation)
    return _to_invitation_response(invitation)


async def revoke_invitation(
    session: AsyncSession,
    principal: AuthenticatedPrincipal,
    invitation_id: UUID,
) -> InvitationResponse:
    """Revoke a pending invitation (requires MANAGE_FAMILY on the elder)."""
    repo = IdentityRepository(session)
    invitation = await repo.get_invitation_by_id(invitation_id)
    if invitation is None:
        raise AppError("NOT_FOUND", "Invitation not found.", 404)

    await require_elder_permission(
        repo,
        user_id=principal.user_id,
        elder_id=invitation.elder_id,
        permission=Permission.MANAGE_FAMILY,
    )
    if invitation.accepted_at is not None:
        raise AppError("CONFLICT", "Accepted invitations cannot be revoked.", 409)

    if invitation.revoked_at is None:
        invitation.revoked_at = datetime.now(UTC)
        await repo.append_audit_log(
            actor_user_id=principal.user_id,
            action="INVITATION_REVOKED",
            resource_type="invitation",
            resource_id=invitation.id,
            metadata={"elder_id": str(invitation.elder_id)},
        )
        await session.commit()
        await session.refresh(invitation)
    return _to_invitation_response(invitation)


async def request_family_connection(
    session: AsyncSession,
    principal: AuthenticatedPrincipal,
    payload: FamilyConnectionRequestCreate,
    *,
    settings: Settings,
    rate_limiter: RateLimiter,
) -> dict[str, str]:
    """Submit a non-enumerating family connection request targeting an elder's account email."""
    await rate_limiter.enforce(
        f"family:request:{principal.user_id}",
        settings.invitation_rate_limit_max,
        settings.invitation_rate_limit_window_seconds,
    )

    repo = IdentityRepository(session)
    roles = await repo.get_user_roles(principal.user_id)
    if "FAMILY" not in roles:
        raise AppError("FORBIDDEN", "Only family accounts can submit connection requests.", 403)

    target_profile = await repo.get_profile_by_email(str(payload.elder_email))
    if target_profile is not None and target_profile.id != principal.user_id:
        elder = await repo.get_elder_by_user_id(target_profile.id)
        if elder is not None:
            existing = await repo.get_family_membership(elder.id, principal.user_id)
            if existing is None:
                session.add(
                    FamilyMembership(
                        elder_id=elder.id,
                        family_user_id=principal.user_id,
                        relationship_label=payload.relationship.strip(),
                        permission_level="VIEW_ONLY",
                        status="PENDING",
                    )
                )
                await repo.append_audit_log(
                    actor_user_id=principal.user_id,
                    action="FAMILY_CONNECTION_REQUESTED",
                    resource_type="elder_profile",
                    resource_id=elder.id,
                )
                await session.commit()

    return {
        "message": (
            "If a matching elder account exists, your connection request has been recorded "
            "for approval."
        )
    }


async def approve_family_membership(
    session: AsyncSession,
    principal: AuthenticatedPrincipal,
    elder_id: UUID,
    membership_id: UUID,
) -> FamilyMembershipResponse:
    """Approve a PENDING family connection request (requires MANAGE_FAMILY)."""
    repo = IdentityRepository(session)
    await require_elder_permission(
        repo, user_id=principal.user_id, elder_id=elder_id, permission=Permission.MANAGE_FAMILY
    )
    membership = await repo.get_family_membership_by_id(elder_id, membership_id)
    if membership is None:
        raise AppError("NOT_FOUND", "Family membership not found.", 404)
    if membership.status == "REVOKED":
        raise AppError("CONFLICT", "Revoked memberships require a fresh invitation.", 409)

    membership.status = "ACTIVE"
    await repo.append_audit_log(
        actor_user_id=principal.user_id,
        action="FAMILY_MEMBERSHIP_APPROVED",
        resource_type="family_membership",
        resource_id=membership.id,
        metadata={"elder_id": str(elder_id)},
    )
    await session.commit()
    refreshed = await repo.list_family_memberships(elder_id)
    for row in refreshed:
        if row.id == membership_id:
            return _to_family_response(row)
    return _to_family_response(membership)


async def revoke_family_membership(
    session: AsyncSession,
    principal: AuthenticatedPrincipal,
    elder_id: UUID,
    membership_id: UUID,
) -> FamilyMembershipResponse:
    """Revoke a family membership immediately terminating elder access."""
    repo = IdentityRepository(session)
    await require_elder_permission(
        repo, user_id=principal.user_id, elder_id=elder_id, permission=Permission.MANAGE_FAMILY
    )
    membership = await repo.get_family_membership_by_id(elder_id, membership_id)
    if membership is None:
        raise AppError("NOT_FOUND", "Family membership not found.", 404)

    elder = await repo.get_elder_by_id(elder_id)
    if (
        elder is not None
        and elder.user_id is None
        and membership.permission_level == "FULL_GUARDIAN"
        and membership.status == "ACTIVE"
    ):
        all_memberships = await repo.list_family_memberships(elder_id)
        other_active_guardians = [
            m
            for m in all_memberships
            if m.id != membership.id
            and m.status == "ACTIVE"
            and m.permission_level == "FULL_GUARDIAN"
        ]
        if not other_active_guardians:
            raise AppError(
                "CONFLICT",
                "Cannot revoke the sole active guardian of an elder profile without its own login.",
                409,
            )

    membership.status = "REVOKED"
    await repo.append_audit_log(
        actor_user_id=principal.user_id,
        action="FAMILY_MEMBERSHIP_REVOKED",
        resource_type="family_membership",
        resource_id=membership.id,
        metadata={"elder_id": str(elder_id), "target_user_id": str(membership.family_user_id)},
    )
    await session.commit()
    refreshed = await repo.list_family_memberships(elder_id)
    for row in refreshed:
        if row.id == membership_id:
            return _to_family_response(row)
    return _to_family_response(membership)


async def revoke_caretaker_assignment(
    session: AsyncSession,
    principal: AuthenticatedPrincipal,
    elder_id: UUID,
    assignment_id: UUID,
) -> CaretakerAssignmentResponse:
    """Revoke a caretaker assignment immediately terminating elder access."""
    repo = IdentityRepository(session)
    await require_elder_permission(
        repo, user_id=principal.user_id, elder_id=elder_id, permission=Permission.MANAGE_CARE
    )
    assignment = await repo.get_caretaker_assignment_by_id(elder_id, assignment_id)
    if assignment is None:
        raise AppError("NOT_FOUND", "Caretaker assignment not found.", 404)

    assignment.status = "REVOKED"
    assignment.revoked_at = datetime.now(UTC)
    await repo.append_audit_log(
        actor_user_id=principal.user_id,
        action="CARETAKER_ASSIGNMENT_REVOKED",
        resource_type="caretaker_assignment",
        resource_id=assignment.id,
        metadata={"elder_id": str(elder_id), "target_user_id": str(assignment.caretaker_user_id)},
    )
    await session.commit()
    refreshed = await repo.list_caretaker_assignments(elder_id)
    for row in refreshed:
        if row.id == assignment_id:
            return _to_caretaker_response(row)
    return _to_caretaker_response(assignment)
