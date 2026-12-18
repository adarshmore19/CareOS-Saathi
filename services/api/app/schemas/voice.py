"""Pydantic v2 schemas for Module E multilingual voice-first interaction."""

from typing import Any, Literal
from uuid import UUID

from pydantic import Field

from app.schemas.common import BaseSchema
from app.schemas.identity import SupportedLanguage

VoiceIntentType = Literal[
    "VIEW_MEDICATIONS",
    "VIEW_APPOINTMENTS",
    "VIEW_SCHEMES",
    "VIEW_DOCUMENTS",
    "VIEW_APPLICATIONS",
    "VIEW_TASKS",
    "CREATE_MEDICATION_REMINDER",
    "MARK_MEDICATION_TAKEN",
    "UNKNOWN",
]


class VoiceInterpretRequest(BaseSchema):
    """Spoken transcript or corrected voice text to interpret safely."""

    transcript: str = Field(min_length=1, max_length=600)
    language: SupportedLanguage = "en"
    elder_id: UUID | None = None


class VoiceInterpretResponse(BaseSchema):
    """Structured interpretation, localized spoken reply, and confirmation guard."""

    transcript: str
    language: SupportedLanguage
    intent: VoiceIntentType
    confidence: float
    spoken_response: str
    requires_confirmation: bool
    confirmation_prompt: str | None = None
    target_route: str | None = None
    suggested_payload: dict[str, Any] = Field(default_factory=dict)
    provider_mode: str


class VoiceCapabilitiesResponse(BaseSchema):
    """Runtime voice provider metadata without leaking credentials."""

    provider_mode: str
    supported_languages: list[SupportedLanguage]
    browser_speech_recommended: bool
    server_stt_configured: bool
    privacy_notice: str
