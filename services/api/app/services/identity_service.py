"""Business logic for onboarding, profiles, elder profiles, and consent records."""

from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AppError
from app.core.security import AuthenticatedPrincipal, Permission
from app.models.identity import ElderProfile, Profile
from app.repositories.identity_repo import IdentityRepository
from app.schemas.identity import (
    ConsentRecordCreateRequest,
    ConsentRecordResponse,
    ElderProfileCreateRequest,
    ElderProfileResponse,
    ElderProfileUpdateRequest,
    OnboardingRequest,
    OnboardingResponse,
    ProfileResponse,
    ProfileUpdateRequest,
)
from app.services.authorization_service import require_elder_permission, resolve_elder_access


def _to_profile_response(profile: Profile, roles: list[str]) -> ProfileResponse:
    return ProfileResponse(
        id=profile.id,
        full_name=profile.full_name,
        email=profile.email,
        phone=profile.phone,
        preferred_language=profile.preferred_language,  # type: ignore[arg-type]
        avatar_url=profile.avatar_url,
        onboarding_completed=profile.onboarding_completed,
        roles=sorted(roles),  # type: ignore[arg-type]
        created_at=profile.created_at,
        updated_at=profile.updated_at,
    )


def _to_elder_response(
    elder: ElderProfile,
    *,
    access_role: str | None = None,
    permission_level: str | None = None,
    permissions: list[str] | None = None,
) -> ElderProfileResponse:
    return ElderProfileResponse(
        id=elder.id,
        user_id=elder.user_id,
        created_by_user_id=elder.created_by_user_id,
        full_name=elder.full_name,
        date_of_birth=elder.date_of_birth,
        gender=elder.gender,
        phone=elder.phone,
        preferred_language=elder.preferred_language,  # type: ignore[arg-type]
        address=elder.address,
        access_role=access_role,  # type: ignore[arg-type]
        permission_level=permission_level,
        permissions=permissions or [],
        created_at=elder.created_at,
        updated_at=elder.updated_at,
    )


async def get_my_profile(
    session: AsyncSession, principal: AuthenticatedPrincipal
) -> ProfileResponse:
    """Return authenticated user's profile or 404 if onboarding has not started."""
    repo = IdentityRepository(session)
    profile = await repo.get_profile(principal.user_id)
    if profile is None:
        raise AppError("PROFILE_NOT_FOUND", "User profile has not been onboarded yet.", 404)
    roles = [r.role for r in profile.roles]
    return _to_profile_response(profile, roles)


async def update_my_profile(
    session: AsyncSession,
    principal: AuthenticatedPrincipal,
    payload: ProfileUpdateRequest,
) -> ProfileResponse:
    """Update authenticated user's own profile and language preference."""
    repo = IdentityRepository(session)
    profile = await repo.get_profile(principal.user_id)
    if profile is None:
        raise AppError("PROFILE_NOT_FOUND", "User profile not found.", 404)

    if payload.full_name is not None:
        profile.full_name = payload.full_name.strip()
    if payload.phone is not None:
        profile.phone = payload.phone.strip() or None
    if payload.preferred_language is not None:
        profile.preferred_language = payload.preferred_language

    await repo.append_audit_log(
        actor_user_id=principal.user_id,
        action="PROFILE_UPDATED",
        resource_type="profile",
        resource_id=profile.id,
        metadata={"updated_fields": sorted(payload.model_fields_set)},
    )
    await session.commit()
    await session.refresh(profile)
    roles = await repo.get_user_roles(principal.user_id)
    return _to_profile_response(profile, roles)


async def complete_onboarding(
    session: AsyncSession,
    principal: AuthenticatedPrincipal,
    payload: OnboardingRequest,
) -> OnboardingResponse:
    """Idempotently onboard an ELDER, FAMILY, or CARETAKER account with consent."""
    if not principal.email:
        raise AppError("INVALID_TOKEN", "Authenticated account must include an email.", 400)

    repo = IdentityRepository(session)
    existing_profile = await repo.get_profile(principal.user_id)
    if existing_profile is not None and existing_profile.onboarding_completed:
        raise AppError("ALREADY_ONBOARDED", "Account onboarding is already completed.", 409)

    if payload.role == "CARETAKER" and payload.elder_profile is not None:
        raise AppError(
            "FORBIDDEN",
            "Caretakers cannot create elder profiles directly; accept an invitation instead.",
            403,
        )

    if existing_profile is None:
        profile = await repo.create_profile(
            user_id=principal.user_id,
            full_name=payload.full_name.strip(),
            email=principal.email,
            phone=payload.phone.strip() if payload.phone else None,
            preferred_language=payload.preferred_language,
            onboarding_completed=True,
        )
    else:
        profile = existing_profile
        profile.full_name = payload.full_name.strip()
        profile.phone = payload.phone.strip() if payload.phone else None
        profile.preferred_language = payload.preferred_language
        profile.onboarding_completed = True

    await repo.ensure_role(principal.user_id, payload.role)

    created_elder: ElderProfile | None = None
    consent_recorded = False

    if payload.role == "ELDER":
        existing_elder = await repo.get_elder_by_user_id(principal.user_id)
        if existing_elder is None:
            elder_input = payload.elder_profile
            created_elder = await repo.create_elder_profile(
                user_id=principal.user_id,
                created_by_user_id=principal.user_id,
                full_name=(
                    elder_input.full_name.strip() if elder_input else payload.full_name.strip()
                ),
                date_of_birth=elder_input.date_of_birth if elder_input else None,
                gender=elder_input.gender if elder_input else None,
                phone=elder_input.phone if elder_input else payload.phone,
                preferred_language=(
                    elder_input.preferred_language if elder_input else payload.preferred_language
                ),
                address=elder_input.address if elder_input else None,
            )
            await repo.create_consent(
                elder_id=created_elder.id,
                granted_by_user_id=principal.user_id,
                consent_type="TERMS_AND_PRIVACY",
            )
            consent_recorded = True
        else:
            created_elder = existing_elder

    elif payload.role == "FAMILY" and payload.elder_profile is not None:
        elder_input = payload.elder_profile
        created_elder = await repo.create_elder_profile(
            user_id=None,
            created_by_user_id=principal.user_id,
            full_name=elder_input.full_name.strip(),
            date_of_birth=elder_input.date_of_birth,
            gender=elder_input.gender,
            phone=elder_input.phone,
            preferred_language=elder_input.preferred_language,
            address=elder_input.address,
        )
        from app.models.identity import FamilyMembership

        session.add(
            FamilyMembership(
                elder_id=created_elder.id,
                family_user_id=principal.user_id,
                relationship_label=(elder_input.relationship or "guardian").strip(),
                permission_level="FULL_GUARDIAN",
                status="ACTIVE",
            )
        )
        await repo.create_consent(
            elder_id=created_elder.id,
            granted_by_user_id=principal.user_id,
            consent_type="TERMS_AND_PRIVACY",
        )
        consent_recorded = True

    await repo.append_audit_log(
        actor_user_id=principal.user_id,
        action="USER_ONBOARDED",
        resource_type="profile",
        resource_id=profile.id,
        metadata={
            "role": payload.role,
            "created_elder_id": str(created_elder.id) if created_elder else None,
        },
    )

    await session.commit()
    await session.refresh(profile)
    roles = await repo.get_user_roles(principal.user_id)

    elder_response: ElderProfileResponse | None = None
    if created_elder is not None:
        await session.refresh(created_elder)
        access = await resolve_elder_access(
            repo, user_id=principal.user_id, elder_id=created_elder.id
        )
        elder_response = _to_elder_response(
            created_elder,
            access_role=access.access_role if access else None,
            permission_level=access.permission_level if access else None,
            permissions=sorted(p.value for p in access.permissions) if access else [],
        )

    return OnboardingResponse(
        profile=_to_profile_response(profile, roles),
        elder_profile=elder_response,
        consent_recorded=consent_recorded,
    )


async def list_my_elders(
    session: AsyncSession, principal: AuthenticatedPrincipal
) -> list[ElderProfileResponse]:
    """List elder profiles the authenticated user is authorized to view."""
    repo = IdentityRepository(session)
    elders = await repo.list_accessible_elders(principal.user_id)
    results: list[ElderProfileResponse] = []
    for elder in elders:
        access = await resolve_elder_access(repo, user_id=principal.user_id, elder_id=elder.id)
        if access is None:
            continue
        results.append(
            _to_elder_response(
                elder,
                access_role=access.access_role,
                permission_level=access.permission_level,
                permissions=sorted(p.value for p in access.permissions),
            )
        )
    return results


async def create_elder_profile(
    session: AsyncSession,
    principal: AuthenticatedPrincipal,
    payload: ElderProfileCreateRequest,
) -> ElderProfileResponse:
    """Create a new elder profile (permitted for ELDER or FAMILY roles only)."""
    repo = IdentityRepository(session)
    roles = await repo.get_user_roles(principal.user_id)
    if "ELDER" not in roles and "FAMILY" not in roles:
        raise AppError(
            "FORBIDDEN",
            "Only elder or family accounts can create elder profiles.",
            403,
        )

    link_self = "ELDER" in roles and "FAMILY" not in roles
    if link_self and await repo.get_elder_by_user_id(principal.user_id) is not None:
        raise AppError("CONFLICT", "An elder profile is already linked to this account.", 409)

    elder = await repo.create_elder_profile(
        user_id=principal.user_id if link_self else None,
        created_by_user_id=principal.user_id,
        full_name=payload.full_name.strip(),
        date_of_birth=payload.date_of_birth,
        gender=payload.gender,
        phone=payload.phone,
        preferred_language=payload.preferred_language,
        address=payload.address,
    )

    if not link_self:
        from app.models.identity import FamilyMembership

        session.add(
            FamilyMembership(
                elder_id=elder.id,
                family_user_id=principal.user_id,
                relationship_label=(payload.relationship or "guardian").strip(),
                permission_level="FULL_GUARDIAN",
                status="ACTIVE",
            )
        )

    await repo.create_consent(
        elder_id=elder.id,
        granted_by_user_id=principal.user_id,
        consent_type="DATA_PROCESSING",
    )
    await repo.append_audit_log(
        actor_user_id=principal.user_id,
        action="ELDER_PROFILE_CREATED",
        resource_type="elder_profile",
        resource_id=elder.id,
    )
    await session.commit()
    await session.refresh(elder)

    access = await resolve_elder_access(repo, user_id=principal.user_id, elder_id=elder.id)
    return _to_elder_response(
        elder,
        access_role=access.access_role if access else None,
        permission_level=access.permission_level if access else None,
        permissions=sorted(p.value for p in access.permissions) if access else [],
    )


async def get_elder_profile_detail(
    session: AsyncSession,
    principal: AuthenticatedPrincipal,
    elder_id: UUID,
) -> ElderProfileResponse:
    """Fetch a single elder profile if authorized with VIEW_PROFILE."""
    repo = IdentityRepository(session)
    access = await require_elder_permission(
        repo, user_id=principal.user_id, elder_id=elder_id, permission=Permission.VIEW_PROFILE
    )
    elder = await repo.get_elder_by_id(elder_id)
    if elder is None:
        raise AppError("NOT_FOUND", "Elder profile not found.", 404)
    return _to_elder_response(
        elder,
        access_role=access.access_role,
        permission_level=access.permission_level,
        permissions=sorted(p.value for p in access.permissions),
    )


async def update_elder_profile_detail(
    session: AsyncSession,
    principal: AuthenticatedPrincipal,
    elder_id: UUID,
    payload: ElderProfileUpdateRequest,
) -> ElderProfileResponse:
    """Update an elder profile if authorized with EDIT_PROFILE."""
    repo = IdentityRepository(session)
    access = await require_elder_permission(
        repo, user_id=principal.user_id, elder_id=elder_id, permission=Permission.EDIT_PROFILE
    )
    elder = await repo.get_elder_by_id(elder_id)
    if elder is None:
        raise AppError("NOT_FOUND", "Elder profile not found.", 404)

    if payload.full_name is not None:
        elder.full_name = payload.full_name.strip()
    if payload.date_of_birth is not None:
        elder.date_of_birth = payload.date_of_birth
    if payload.gender is not None:
        elder.gender = payload.gender
    if payload.phone is not None:
        elder.phone = payload.phone
    if payload.preferred_language is not None:
        elder.preferred_language = payload.preferred_language
    if payload.address is not None:
        elder.address = payload.address

    await repo.append_audit_log(
        actor_user_id=principal.user_id,
        action="ELDER_PROFILE_UPDATED",
        resource_type="elder_profile",
        resource_id=elder.id,
        metadata={"updated_fields": sorted(payload.model_fields_set)},
    )
    await session.commit()
    await session.refresh(elder)

    return _to_elder_response(
        elder,
        access_role=access.access_role,
        permission_level=access.permission_level,
        permissions=sorted(p.value for p in access.permissions),
    )


async def list_elder_consents(
    session: AsyncSession,
    principal: AuthenticatedPrincipal,
    elder_id: UUID,
) -> list[ConsentRecordResponse]:
    """List consent records for an authorized elder."""
    repo = IdentityRepository(session)
    await require_elder_permission(
        repo, user_id=principal.user_id, elder_id=elder_id, permission=Permission.VIEW_PROFILE
    )
    records = await repo.list_consents(elder_id)
    return [
        ConsentRecordResponse(
            id=r.id,
            elder_id=r.elder_id,
            granted_by_user_id=r.granted_by_user_id,
            consent_type=r.consent_type,
            status=r.status,  # type: ignore[arg-type]
            granted_at=r.granted_at,
            revoked_at=r.revoked_at,
        )
        for r in records
    ]


async def grant_elder_consent(
    session: AsyncSession,
    principal: AuthenticatedPrincipal,
    elder_id: UUID,
    payload: ConsentRecordCreateRequest,
) -> ConsentRecordResponse:
    """Record a granted consent for an elder (requires MANAGE_FAMILY)."""
    repo = IdentityRepository(session)
    await require_elder_permission(
        repo, user_id=principal.user_id, elder_id=elder_id, permission=Permission.MANAGE_FAMILY
    )
    record = await repo.create_consent(
        elder_id=elder_id,
        granted_by_user_id=principal.user_id,
        consent_type=payload.consent_type,
    )
    await repo.append_audit_log(
        actor_user_id=principal.user_id,
        action="CONSENT_GRANTED",
        resource_type="consent_record",
        resource_id=record.id,
        metadata={"elder_id": str(elder_id), "consent_type": payload.consent_type},
    )
    await session.commit()
    await session.refresh(record)
    return ConsentRecordResponse(
        id=record.id,
        elder_id=record.elder_id,
        granted_by_user_id=record.granted_by_user_id,
        consent_type=record.consent_type,
        status=record.status,  # type: ignore[arg-type]
        granted_at=record.granted_at,
        revoked_at=record.revoked_at,
    )


async def revoke_elder_consent(
    session: AsyncSession,
    principal: AuthenticatedPrincipal,
    elder_id: UUID,
    consent_id: UUID,
) -> ConsentRecordResponse:
    """Revoke a consent record for an elder (requires MANAGE_FAMILY)."""
    repo = IdentityRepository(session)
    await require_elder_permission(
        repo, user_id=principal.user_id, elder_id=elder_id, permission=Permission.MANAGE_FAMILY
    )
    record = await repo.get_consent_by_id(elder_id, consent_id)
    if record is None:
        raise AppError("NOT_FOUND", "Consent record not found.", 404)
    if record.status != "REVOKED":
        record.status = "REVOKED"
        record.revoked_at = datetime.now(UTC)
        await repo.append_audit_log(
            actor_user_id=principal.user_id,
            action="CONSENT_REVOKED",
            resource_type="consent_record",
            resource_id=record.id,
            metadata={"elder_id": str(elder_id), "consent_type": record.consent_type},
        )
        await session.commit()
        await session.refresh(record)

    return ConsentRecordResponse(
        id=record.id,
        elder_id=record.elder_id,
        granted_by_user_id=record.granted_by_user_id,
        consent_type=record.consent_type,
        status=record.status,  # type: ignore[arg-type]
        granted_at=record.granted_at,
        revoked_at=record.revoked_at,
    )
