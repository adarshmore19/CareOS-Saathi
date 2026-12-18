"""Dependency providers for FastAPI route handlers, database sessions, and authorization."""

from collections.abc import AsyncIterator, Callable, Coroutine
from typing import Annotated, Any
from uuid import UUID

from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from redis.asyncio import Redis
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession

from app.core.config import Settings
from app.core.exceptions import AppError
from app.core.rate_limit import RateLimiter
from app.core.security import (
    AuthenticatedPrincipal,
    ElderAccessContext,
    JWKSKeyProvider,
    Permission,
    verify_supabase_jwt,
)
from app.repositories.identity_repo import IdentityRepository
from app.services.authorization_service import require_elder_permission
from app.services.email_service import EmailDeliveryService, build_email_delivery_service

_bearer_scheme = HTTPBearer(auto_error=False)


def get_app_settings(request: Request) -> Settings:
    """Retrieve validated Settings attached to app state."""
    return request.app.state.settings


def get_db_engine(request: Request) -> AsyncEngine:
    """Retrieve the async SQLAlchemy engine from app state."""
    return request.app.state.db_engine


def get_redis_client(request: Request) -> Redis | None:
    """Retrieve the async Redis client from app state."""
    return getattr(request.app.state, "redis_client", None)


def get_jwks_provider(request: Request) -> JWKSKeyProvider | None:
    """Retrieve cached JWKS provider from app state."""
    return getattr(request.app.state, "jwks_provider", None)


def get_rate_limiter(request: Request) -> RateLimiter:
    """Retrieve rate limiter attached to app state."""
    limiter = getattr(request.app.state, "rate_limiter", None)
    if limiter is None:
        limiter = RateLimiter(get_redis_client(request))
        request.app.state.rate_limiter = limiter
    return limiter


def get_email_delivery_service(
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> EmailDeliveryService:
    """Provide configured invitation email delivery service."""
    return build_email_delivery_service(settings)


async def get_db_session(request: Request) -> AsyncIterator[AsyncSession]:
    """Yield an async SQLAlchemy session from app state session factory."""
    session_factory = request.app.state.session_factory
    async with session_factory() as session:
        yield session


async def get_current_principal(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer_scheme)],
    settings: Annotated[Settings, Depends(get_app_settings)],
    jwks_provider: Annotated[JWKSKeyProvider | None, Depends(get_jwks_provider)],
) -> AuthenticatedPrincipal:
    """Verify Supabase bearer JWT and return the authenticated principal."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise AppError("UNAUTHORIZED", "Authentication credentials were not provided.", 401)
    return await verify_supabase_jwt(
        credentials.credentials,
        settings=settings,
        jwks_provider=jwks_provider,
    )


def require_elder_access(
    permission: Permission,
) -> Callable[..., Coroutine[Any, Any, ElderAccessContext]]:
    """Return a FastAPI dependency enforcing `permission` over `elder_id` path parameter."""

    async def _dependency(
        elder_id: UUID,
        principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
        session: Annotated[AsyncSession, Depends(get_db_session)],
    ) -> ElderAccessContext:
        repo = IdentityRepository(session)
        return await require_elder_permission(
            repo,
            user_id=principal.user_id,
            elder_id=elder_id,
            permission=permission,
        )

    return _dependency


async def require_admin_user(
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> AuthenticatedPrincipal:
    """Require an explicit ADMIN role assignment stored in user_roles."""
    roles = await IdentityRepository(session).get_user_roles(principal.user_id)
    if "ADMIN" not in roles:
        raise AppError("FORBIDDEN", "Administrator role is required for this operation.", 403)
    return principal
