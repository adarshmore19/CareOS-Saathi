"""Authentication verification and user onboarding endpoints."""

from typing import Annotated

from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_app_settings, get_current_principal, get_db_session
from app.core.config import Settings
from app.core.security import AuthenticatedPrincipal
from app.schemas.common import ApiEnvelope
from app.schemas.identity import OnboardingRequest, OnboardingResponse
from app.services.health_service import build_api_meta
from app.services.identity_service import complete_onboarding

router = APIRouter(prefix="/auth", tags=["auth"])


@router.get("/session", response_model=ApiEnvelope[dict[str, str | None]])
async def verify_session(
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[dict[str, str | None]]:
    """Confirm the caller's Supabase JWT is valid and return verified subject claims."""
    return ApiEnvelope(
        status="success",
        data={
            "userId": str(principal.user_id),
            "email": principal.email,
            "role": principal.role,
        },
        meta=build_api_meta(settings),
    )


@router.post(
    "/onboarding",
    response_model=ApiEnvelope[OnboardingResponse],
    status_code=status.HTTP_201_CREATED,
)
async def onboard_user(
    payload: OnboardingRequest,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[OnboardingResponse]:
    """Complete multi-step user onboarding for ELDER, FAMILY, or CARETAKER roles."""
    result = await complete_onboarding(session, principal, payload)
    return ApiEnvelope(status="success", data=result, meta=build_api_meta(settings))
