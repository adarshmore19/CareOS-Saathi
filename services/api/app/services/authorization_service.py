"""Server-side authorization and elder relationship resolution."""

from uuid import UUID

from app.core.exceptions import AppError
from app.core.security import (
    CARETAKER_PERMISSION_MAP,
    ELDER_OWNER_PERMISSIONS,
    FAMILY_PERMISSION_MAP,
    ElderAccessContext,
    Permission,
)
from app.repositories.identity_repo import IdentityRepository


async def resolve_elder_access(
    repo: IdentityRepository,
    *,
    user_id: UUID,
    elder_id: UUID,
) -> ElderAccessContext | None:
    """Resolve effective permissions for `user_id` over `elder_id` from active links only."""
    elder = await repo.get_elder_by_id(elder_id)
    if elder is None:
        return None

    if elder.user_id == user_id:
        return ElderAccessContext(
            elder_id=elder.id,
            access_role="ELDER",
            permission_level="OWNER",
            permissions=ELDER_OWNER_PERMISSIONS,
        )

    granted_permissions: set[Permission] = set()
    best_role: str | None = None
    best_level: str | None = None

    family = await repo.get_family_membership(elder_id, user_id)
    if family is not None and family.status == "ACTIVE":
        perms = FAMILY_PERMISSION_MAP.get(family.permission_level, frozenset())
        granted_permissions.update(perms)
        best_role = "FAMILY"
        best_level = family.permission_level

    caretaker = await repo.get_caretaker_assignment(elder_id, user_id)
    if caretaker is not None and caretaker.status == "ACTIVE":
        perms = CARETAKER_PERMISSION_MAP.get(caretaker.permission_level, frozenset())
        granted_permissions.update(perms)
        if best_role is None:
            best_role = "CARETAKER"
            best_level = caretaker.permission_level

    if not granted_permissions or best_role is None or best_level is None:
        return None

    return ElderAccessContext(
        elder_id=elder.id,
        access_role=best_role,
        permission_level=best_level,
        permissions=frozenset(granted_permissions),
    )


async def require_elder_permission(
    repo: IdentityRepository,
    *,
    user_id: UUID,
    elder_id: UUID,
    permission: Permission,
) -> ElderAccessContext:
    """Enforce that `user_id` holds `permission` on `elder_id`, else raise 403/404."""
    elder = await repo.get_elder_by_id(elder_id)
    if elder is None:
        raise AppError("NOT_FOUND", "Elder profile not found.", 404)

    context = await resolve_elder_access(repo, user_id=user_id, elder_id=elder_id)
    if context is None or permission not in context.permissions:
        raise AppError(
            "FORBIDDEN",
            "You do not have permission to access or modify this elder profile.",
            403,
        )
    return context
