"""Pydantic schemas for Phase 1 identity, onboarding, relationships, and consent."""

from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import EmailStr, Field, field_validator

from app.schemas.common import BaseSchema

SupportedLanguage = Literal["en", "hi", "mr"]
AssignableRole = Literal["ELDER", "FAMILY", "CARETAKER"]
ProfileRole = Literal["ELDER", "FAMILY", "CARETAKER", "ADMIN"]
FamilyPermissionLevel = Literal["VIEW_ONLY", "CARE_MANAGER", "FULL_GUARDIAN"]
CaretakerPermissionLevel = Literal["VIEW_ONLY", "CARE_ASSISTANT"]
MembershipStatus = Literal["PENDING", "ACTIVE", "REVOKED"]
CaretakerAssignmentStatus = Literal["ACTIVE", "REVOKED"]
ConsentStatus = Literal["GRANTED", "REVOKED"]


class ProfileResponse(BaseSchema):
    """Authenticated user profile with assigned roles."""

    id: UUID
    full_name: str
    email: str
    phone: str | None = None
    preferred_language: SupportedLanguage
    avatar_url: str | None = None
    onboarding_completed: bool
    roles: list[ProfileRole]
    created_at: datetime
    updated_at: datetime


class ProfileUpdateRequest(BaseSchema):
    """Editable fields on the user's own profile."""

    full_name: str | None = Field(default=None, min_length=2, max_length=200)
    phone: str | None = Field(default=None, max_length=32)
    preferred_language: SupportedLanguage | None = None


def _validate_dob_not_future(value: date | None) -> date | None:
    if value is not None and value > date.today():
        raise ValueError("Date of birth cannot be in the future.")
    return value


class ElderProfileCreateRequest(BaseSchema):
    """Payload to create an elder profile."""

    full_name: str = Field(min_length=2, max_length=200)
    date_of_birth: date | None = None
    gender: str | None = Field(default=None, max_length=32)
    phone: str | None = Field(default=None, max_length=32)
    preferred_language: SupportedLanguage = "en"
    address: str | None = Field(default=None, max_length=500)
    relationship: str | None = Field(default="guardian", max_length=64)

    _check_dob = field_validator("date_of_birth")(_validate_dob_not_future)


class ElderProfileUpdateRequest(BaseSchema):
    """Partial update payload for an elder profile."""

    full_name: str | None = Field(default=None, min_length=2, max_length=200)
    date_of_birth: date | None = None
    gender: str | None = Field(default=None, max_length=32)
    phone: str | None = Field(default=None, max_length=32)
    preferred_language: SupportedLanguage | None = None
    address: str | None = Field(default=None, max_length=500)

    _check_dob = field_validator("date_of_birth")(_validate_dob_not_future)


class ElderProfileResponse(BaseSchema):
    """Authorized elder profile response."""

    id: UUID
    user_id: UUID | None = None
    created_by_user_id: UUID
    full_name: str
    date_of_birth: date | None = None
    gender: str | None = None
    phone: str | None = None
    preferred_language: SupportedLanguage
    address: str | None = None
    access_role: AssignableRole | None = None
    permission_level: str | None = None
    permissions: list[str] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime


class OnboardingRequest(BaseSchema):
    """Multi-step user onboarding payload."""

    role: AssignableRole
    full_name: str = Field(min_length=2, max_length=200)
    phone: str | None = Field(default=None, max_length=32)
    preferred_language: SupportedLanguage = "en"
    accepted_privacy_consent: Literal[True]
    elder_profile: ElderProfileCreateRequest | None = None


class OnboardingResponse(BaseSchema):
    """Onboarding completion result."""

    profile: ProfileResponse
    elder_profile: ElderProfileResponse | None = None
    consent_recorded: bool


class FamilyMembershipResponse(BaseSchema):
    """Family relationship record for an elder."""

    id: UUID
    elder_id: UUID
    family_user_id: UUID
    family_full_name: str | None = None
    family_email: str | None = None
    relationship: str
    permission_level: FamilyPermissionLevel
    status: MembershipStatus
    created_at: datetime
    updated_at: datetime


class CaretakerAssignmentResponse(BaseSchema):
    """Caretaker assignment record for an elder."""

    id: UUID
    elder_id: UUID
    caretaker_user_id: UUID
    caretaker_full_name: str | None = None
    caretaker_email: str | None = None
    permission_level: CaretakerPermissionLevel
    status: CaretakerAssignmentStatus
    assigned_at: datetime
    revoked_at: datetime | None = None


class ConsentRecordCreateRequest(BaseSchema):
    """Grant a specific elder care or data-processing consent."""

    consent_type: Literal[
        "DATA_PROCESSING",
        "FAMILY_CARE_COORDINATION",
        "CARETAKER_ACCESS",
        "TERMS_AND_PRIVACY",
    ]


class ConsentRecordResponse(BaseSchema):
    """Consent record response."""

    id: UUID
    elder_id: UUID
    granted_by_user_id: UUID
    consent_type: str
    status: ConsentStatus
    granted_at: datetime
    revoked_at: datetime | None = None


class InvitationCreateRequest(BaseSchema):
    """Create a cryptographically hashed family or caretaker invitation."""

    invitee_email: EmailStr
    intended_role: Literal["FAMILY", "CARETAKER"]
    relationship: str | None = Field(default=None, max_length=64)
    permission_level: str

    @field_validator("permission_level")
    @classmethod
    def validate_permission_for_role(cls, value: str, info: object) -> str:
        data = getattr(info, "data", {})
        role = data.get("intended_role")
        if role == "FAMILY" and value not in {"VIEW_ONLY", "CARE_MANAGER", "FULL_GUARDIAN"}:
            raise ValueError("Invalid permission level for FAMILY invitation.")
        if role == "CARETAKER" and value not in {"VIEW_ONLY", "CARE_ASSISTANT"}:
            raise ValueError("Invalid permission level for CARETAKER invitation.")
        return value


class InvitationAcceptRequest(BaseSchema):
    """Accept an invitation using its raw secret token."""

    token: str = Field(min_length=16, max_length=256)


class FamilyConnectionRequestCreate(BaseSchema):
    """Family member requests to connect with an existing elder by registered email."""

    elder_email: EmailStr
    relationship: str = Field(min_length=2, max_length=64)


class InvitationResponse(BaseSchema):
    """Invitation metadata (dev_preview_token populated only in development/test)."""

    id: UUID
    elder_id: UUID
    invited_by_user_id: UUID
    invitee_email: str
    intended_role: Literal["FAMILY", "CARETAKER"]
    relationship: str | None = None
    permission_level: str
    expires_at: datetime
    accepted_at: datetime | None = None
    revoked_at: datetime | None = None
    created_at: datetime
    dev_preview_token: str | None = None


class ElderRelationshipsResponse(BaseSchema):
    """Combined family, caretaker, and invitation state for an elder."""

    elder_id: UUID
    family_memberships: list[FamilyMembershipResponse]
    caretaker_assignments: list[CaretakerAssignmentResponse]
    invitations: list[InvitationResponse]
