"""Privacy-first multilingual voice intent parser for English, Hindi, and Marathi."""

from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.security import Permission
from app.repositories.care_repo import CareRepository
from app.repositories.identity_repo import IdentityRepository
from app.schemas.identity import SupportedLanguage
from app.schemas.voice import VoiceCapabilitiesResponse, VoiceInterpretResponse
from app.services.authorization_service import require_elder_permission

_RESPONSES: dict[str, dict[SupportedLanguage, str]] = {
    "VIEW_MEDICATIONS": {
        "en": "Opening your medication schedule checklist so you can review your medicines.",
        "hi": "आपकी दवाइयों की समय-सारणी खोल रही हूँ ताकि आप अपनी दवाइयाँ देख सकें।",
        "mr": "तुमचे औषधांचे वेळापत्रक उघडत आहे जेणेकरून तुम्ही तुमची औषधे तपासू शकाल.",
    },
    "VIEW_APPOINTMENTS": {
        "en": "Checking your upcoming doctor appointments and health follow-ups.",
        "hi": "आपकी आगामी डॉक्टर अपॉइंटमेंट और फॉलो-अप जानकारी दिखा रही हूँ।",
        "mr": "तुमच्या आगामी डॉक्टर भेटी आणि फॉलो-अप तपशील तपासत आहे.",
    },
    "VIEW_SCHEMES": {
        "en": "Opening verified government welfare schemes and eligibility checks.",
        "hi": "सत्यापित सरकारी कल्याणकारी योजनाएँ और पात्रता जांच खोल रही हूँ।",
        "mr": "पडताळलेल्या सरकारी कल्याणकारी योजना आणि पात्रता तपासणी उघडत आहे.",
    },
    "VIEW_DOCUMENTS": {
        "en": "Opening your secure document vault.",
        "hi": "आपकी सुरक्षित दस्तावेज़ तिजोरी खोल रही हूँ।",
        "mr": "तुमची सुरक्षित कागदपत्र तिजोरी उघडत आहे.",
    },
    "VIEW_APPLICATIONS": {
        "en": "Opening your guided benefit applications and status timeline.",
        "hi": "आपके लाभ आवेदन और उनकी स्थिति समयरेखा खोल रही हूँ।",
        "mr": "तुमचे लाभ अर्ज आणि स्थिती वेळरेषा उघडत आहे.",
    },
    "VIEW_TASKS": {
        "en": "Opening your care tasks and daily reminders.",
        "hi": "आपके देखभाल कार्य और दैनिक रिमाइंडर खोल रही हूँ।",
        "mr": "तुमची काळजी कामे आणि दैनंदिन स्मरणपत्रे उघडत आहे.",
    },
    "CREATE_MEDICATION_REMINDER": {
        "en": "Please confirm before adding or syncing a medication reminder.",
        "hi": "दवा रिमाइंडर जोड़ने से पहले कृपया पुष्टि करें।",
        "mr": "औषध स्मरणपत्र जोडण्यापूर्वी कृपया खात्री करा.",
    },
    "MARK_MEDICATION_TAKEN": {
        "en": "Please confirm on screen before recording this medication dose as taken.",
        "hi": "दवा की खुराक दर्ज करने से पहले कृपया स्क्रीन पर पुष्टि करें।",
        "mr": "औषधाचा डोस घेतला म्हणून नोंदवण्यापूर्वी कृपया खात्री करा.",
    },
    "UNKNOWN": {
        "en": (
            "I did not recognize a specific care command. "
            "You can ask about medicines, appointments, documents, schemes, or applications."
        ),
        "hi": (
            "यह निर्देश स्पष्ट नहीं हो पाया। आप दवाइयों, अपॉइंटमेंट, "
            "दस्तावेज़, योजनाओं या आवेदनों के बारे में पूछ सकते हैं।"
        ),
        "mr": (
            "हा आवाज आदेश स्पष्ट समजला नाही. तुम्ही औषधे, डॉक्टर भेटी, "
            "कागदपत्रे, योजना किंवा अर्जांबद्दल विचारू शकता."
        ),
    },
}

_CONFIRMATIONS: dict[str, dict[SupportedLanguage, str]] = {
    "CREATE_MEDICATION_REMINDER": {
        "en": "Confirm opening the medication schedule form to add or sync a reminder?",
        "hi": "क्या आप नया दवा रिमाइंडर जोड़ने के लिए फॉर्म खोलना चाहते हैं?",
        "mr": "नवीन औषध स्मरणपत्र जोडण्यासाठी फॉर्म उघडायचा का?",
    },
    "MARK_MEDICATION_TAKEN": {
        "en": "Confirm opening your daily medication checklist to record a dose?",
        "hi": "क्या आप खुराक दर्ज करने के लिए दवा सूची खोलना चाहते हैं?",
        "mr": "औषधाचा डोस नोंदवण्यासाठी यादी उघडायची का?",
    },
}


def get_voice_capabilities(settings: Settings) -> VoiceCapabilitiesResponse:
    """Describe active voice capabilities safely."""
    return VoiceCapabilitiesResponse(
        provider_mode=settings.voice_provider,
        supported_languages=["en", "hi", "mr"],
        browser_speech_recommended=True,
        server_stt_configured=False,
        privacy_notice=(
            "Voice commands are interpreted locally on the API using your confirmed text "
            "transcript. Raw audio files and sensitive medical documents are never sent to "
            "external AI APIs."
        ),
    )


async def interpret_voice_command(
    session: AsyncSession,
    *,
    settings: Settings,
    user_id: UUID,
    transcript: str,
    language: SupportedLanguage,
    elder_id: UUID | None = None,
) -> VoiceInterpretResponse:
    """Interpret user transcript safely in en/hi/mr without executing unconfirmed writes."""
    cleaned = " ".join(transcript.strip().split())
    lowered = cleaned.lower()

    if elder_id is not None:
        await require_elder_permission(
            IdentityRepository(session),
            user_id=user_id,
            elder_id=elder_id,
            permission=Permission.VIEW_CARE,
        )

    intent = "UNKNOWN"
    confidence = 0.35
    target_route: str | None = None
    requires_confirmation = False
    confirmation_prompt: str | None = None
    suggested_payload: dict[str, object] = {}

    if any(
        kw in lowered for kw in ("remind", "reminder", "रिमाइंडर", "याद", "आठवण", "स्मरणपत्र")
    ) and any(kw in lowered for kw in ("med", "pill", "tablet", "औषध", "दवा", "गोळी")):
        intent = "CREATE_MEDICATION_REMINDER"
        confidence = 0.88
        target_route = "/medications"
        requires_confirmation = True
        confirmation_prompt = _CONFIRMATIONS[intent][language]
    elif any(kw in lowered for kw in ("mark", "took", "taken", "घेतल", "ली है", "खाई")) and any(
        kw in lowered for kw in ("med", "dose", "औषध", "दवा", "डोस", "गोळी")
    ):
        intent = "MARK_MEDICATION_TAKEN"
        confidence = 0.86
        target_route = "/medications"
        requires_confirmation = True
        confirmation_prompt = _CONFIRMATIONS[intent][language]
    elif any(
        kw in lowered
        for kw in (
            "appointment",
            "doctor",
            "अपॉइंटमेंट",
            "डॉक्टर",
            "भेटी",
            "चेकअप",
            "checkup",
        )
    ):
        intent = "VIEW_APPOINTMENTS"
        confidence = 0.91
        target_route = "/my-care"
        if elder_id is not None:
            _appts, total_appts = await CareRepository(session).list_appointments(
                elder_id, status="SCHEDULED", limit=5, offset=0
            )
            suggested_payload["upcoming_appointments_count"] = total_appts
    elif any(
        kw in lowered
        for kw in ("scheme", "benefit", "pension", "eligible", "योजना", "पात्र", "निवृत्तीवेतन")
    ):
        intent = "VIEW_SCHEMES"
        confidence = 0.92
        target_route = "/schemes"
    elif any(kw in lowered for kw in ("application", "apply", "अर्ज", "आवेदन", "status")):
        intent = "VIEW_APPLICATIONS"
        confidence = 0.88
        target_route = "/applications"
    elif any(
        kw in lowered
        for kw in ("document", "aadhaar", "pan", "certificate", "कागदपत्र", "दस्तावेज़", "आधार")
    ):
        intent = "VIEW_DOCUMENTS"
        confidence = 0.9
        target_route = "/documents"
    elif any(
        kw in lowered
        for kw in ("med", "medicine", "pill", "tablet", "औषध", "दवा", "गोळी", "दवाइयां")
    ):
        intent = "VIEW_MEDICATIONS"
        confidence = 0.9
        target_route = "/medications"
        if elder_id is not None:
            _meds, total_meds = await CareRepository(session).list_medications(
                elder_id, status="ACTIVE", limit=5, offset=0
            )
            suggested_payload["active_medications_count"] = total_meds
    elif any(kw in lowered for kw in ("task", "chore", "काम", "कार्य", "care")):
        intent = "VIEW_TASKS"
        confidence = 0.85
        target_route = "/my-care"

    return VoiceInterpretResponse(
        transcript=cleaned,
        language=language,
        intent=intent,  # type: ignore[arg-type]
        confidence=confidence,
        spoken_response=_RESPONSES[intent][language],
        requires_confirmation=requires_confirmation,
        confirmation_prompt=confirmation_prompt,
        target_route=target_route,
        suggested_payload=suggested_payload,
        provider_mode=settings.voice_provider,
    )
