"""Authenticated user profile endpoints."""

from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_app_settings, get_current_principal, get_db_session
from app.core.config import Settings
from app.core.security import AuthenticatedPrincipal
from app.schemas.common import ApiEnvelope
from app.schemas.identity import ProfileResponse, ProfileUpdateRequest
from app.services.health_service import build_api_meta
from app.services.identity_service import get_my_profile, update_my_profile

router = APIRouter(prefix="/profiles", tags=["profiles"])


@router.get("/me", response_model=ApiEnvelope[ProfileResponse])
async def read_my_profile(
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[ProfileResponse]:
    """Return the authenticated user's profile and assigned roles."""
    profile = await get_my_profile(session, principal)
    return ApiEnvelope(status="success", data=profile, meta=build_api_meta(settings))


@router.patch("/me", response_model=ApiEnvelope[ProfileResponse])
async def patch_my_profile(
    payload: ProfileUpdateRequest,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[ProfileResponse]:
    """Update the authenticated user's profile and language preference."""
    profile = await update_my_profile(session, principal, payload)
    return ApiEnvelope(status="success", data=profile, meta=build_api_meta(settings))
