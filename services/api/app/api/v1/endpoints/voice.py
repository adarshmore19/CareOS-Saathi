"""Module E multilingual voice interaction endpoints."""

from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_app_settings, get_current_principal, get_db_session
from app.core.config import Settings
from app.core.security import AuthenticatedPrincipal
from app.schemas.common import ApiEnvelope
from app.schemas.voice import (
    VoiceCapabilitiesResponse,
    VoiceInterpretRequest,
    VoiceInterpretResponse,
)
from app.services import voice_service
from app.services.health_service import build_api_meta

router = APIRouter(prefix="/voice", tags=["voice"])


@router.get("/capabilities", response_model=ApiEnvelope[VoiceCapabilitiesResponse])
async def read_voice_capabilities(
    _principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[VoiceCapabilitiesResponse]:
    """Return active voice provider mode and privacy guarantees."""
    return ApiEnvelope(
        status="success",
        data=voice_service.get_voice_capabilities(settings),
        meta=build_api_meta(settings),
    )


@router.post("/interpret", response_model=ApiEnvelope[VoiceInterpretResponse])
async def interpret_voice_transcript(
    payload: VoiceInterpretRequest,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[VoiceInterpretResponse]:
    """Parse a confirmed spoken transcript in en/hi/mr without performing unconfirmed writes."""
    data = await voice_service.interpret_voice_command(
        session,
        settings=settings,
        user_id=principal.user_id,
        transcript=payload.transcript,
        language=payload.language,
        elder_id=payload.elder_id,
    )
    return ApiEnvelope(status="success", data=data, meta=build_api_meta(settings))
