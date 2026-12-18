"""Pydantic v2 schemas for Modules B, C, and D: schemes, eligibility, and applications."""

from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import Field, HttpUrl, model_validator

from app.schemas.common import BaseSchema
from app.schemas.documents import DocumentCategory

AuthorityLevel = Literal["CENTRAL", "STATE"]
SchemeCategory = Literal[
    "SENIOR_CITIZEN_WELFARE",
    "PENSION",
    "HEALTHCARE",
    "FINANCIAL_ASSISTANCE",
    "DISABILITY_SUPPORT",
    "HOUSING",
    "FOOD_SECURITY",
    "STATE_WELFARE",
    "CENTRAL_WELFARE",
]
SchemeSourceType = Literal["VERIFIED_OFFICIAL", "ADMIN_MANAGED", "UNVERIFIED_COMMUNITY"]
EligibilityResultStatus = Literal[
    "ELIGIBLE",
    "POTENTIALLY_ELIGIBLE",
    "INELIGIBLE",
    "INSUFFICIENT_INFO",
]
ApplicationStatus = Literal[
    "DRAFT",
    "READY_FOR_REVIEW",
    "SUBMITTED",
    "UNDER_REVIEW",
    "ADDITIONAL_INFORMATION_REQUIRED",
    "APPROVED",
    "REJECTED",
    "WITHDRAWN",
]
SubmissionMode = Literal["GUIDED_MANUAL", "OFFICIAL_PORTAL_REDIRECT"]
RuleOperator = Literal["gte", "lte", "eq", "neq", "in", "boolean_true", "boolean_false", "or_group"]


class EligibilitySubRuleSchema(BaseSchema):
    """Atomic predicate inside an OR-group eligibility rule."""

    rule_id: str = Field(min_length=1, max_length=64)
    field: str = Field(min_length=1, max_length=64)
    operator: Literal["gte", "lte", "eq", "neq", "in", "boolean_true", "boolean_false"]
    value: Any = None
    label: str = Field(min_length=1, max_length=300)
    source: str = Field(min_length=1, max_length=300)


class EligibilityRuleSchema(BaseSchema):
    """Declarative structured eligibility rule attached to a government scheme."""

    rule_id: str = Field(min_length=1, max_length=64)
    field: str = Field(min_length=1, max_length=64)
    operator: RuleOperator
    value: Any = None
    mandatory: bool = True
    label: str = Field(min_length=1, max_length=300)
    source: str = Field(min_length=1, max_length=300)
    sub_rules: list[EligibilitySubRuleSchema] = Field(default_factory=list)


class SchemeCreateRequest(BaseSchema):
    """Admin payload to publish or create a government welfare scheme."""

    slug: str = Field(min_length=3, max_length=120, pattern=r"^[a-z0-9-]+$")
    title: str = Field(min_length=3, max_length=240)
    title_hi: str | None = Field(default=None, max_length=240)
    title_mr: str | None = Field(default=None, max_length=240)
    authority: str = Field(min_length=2, max_length=200)
    authority_level: AuthorityLevel
    state_code: str | None = Field(default=None, max_length=16)
    category: SchemeCategory
    description: str = Field(min_length=10, max_length=4000)
    benefits_summary: str = Field(min_length=5, max_length=3000)
    application_process: str = Field(min_length=5, max_length=4000)
    official_source_url: HttpUrl
    required_document_categories: list[DocumentCategory] = Field(default_factory=list)
    eligibility_rules: list[EligibilityRuleSchema] = Field(default_factory=list)
    rule_version: str = Field(default="2026.1", min_length=1, max_length=32)
    is_verified: bool = False
    source_type: SchemeSourceType = "ADMIN_MANAGED"
    is_active: bool = True


class SchemeUpdateRequest(BaseSchema):
    """Admin partial update payload for a government welfare scheme."""

    title: str | None = Field(default=None, min_length=3, max_length=240)
    title_hi: str | None = Field(default=None, max_length=240)
    title_mr: str | None = Field(default=None, max_length=240)
    authority: str | None = Field(default=None, min_length=2, max_length=200)
    authority_level: AuthorityLevel | None = None
    state_code: str | None = Field(default=None, max_length=16)
    category: SchemeCategory | None = None
    description: str | None = Field(default=None, min_length=10, max_length=4000)
    benefits_summary: str | None = Field(default=None, min_length=5, max_length=3000)
    application_process: str | None = Field(default=None, min_length=5, max_length=4000)
    official_source_url: HttpUrl | None = None
    required_document_categories: list[DocumentCategory] | None = None
    eligibility_rules: list[EligibilityRuleSchema] | None = None
    rule_version: str | None = Field(default=None, min_length=1, max_length=32)
    is_verified: bool | None = None
    source_type: SchemeSourceType | None = None
    is_active: bool | None = None


class SchemeResponse(BaseSchema):
    """Public or authenticated government scheme catalog record."""

    id: UUID
    slug: str
    title: str
    title_hi: str | None = None
    title_mr: str | None = None
    authority: str
    authority_level: AuthorityLevel
    state_code: str | None = None
    category: SchemeCategory
    description: str
    benefits_summary: str
    application_process: str
    official_source_url: str
    required_document_categories: list[str]
    eligibility_rules: list[dict[str, Any]]
    rule_version: str
    is_verified: bool
    source_type: SchemeSourceType
    last_verified_at: datetime | None = None
    is_active: bool
    is_saved: bool = False
    created_at: datetime
    updated_at: datetime


class SaveSchemeRequest(BaseSchema):
    """Bookmark a scheme optionally linked to an elder."""

    elder_id: UUID | None = None
    notes: str | None = Field(default=None, max_length=500)


class SavedSchemeResponse(BaseSchema):
    """User saved scheme record."""

    id: UUID
    user_id: UUID
    elder_id: UUID | None = None
    scheme: SchemeResponse
    notes: str | None = None
    created_at: datetime


class SchemeCompareResponse(BaseSchema):
    """Side-by-side structured comparison of selected schemes."""

    schemes: list[SchemeResponse]
    all_required_documents: list[str]


class EligibilityEvaluationRequest(BaseSchema):
    """Inputs supplied by user/profile/documents for transparent eligibility evaluation."""

    age: int | None = None
    state_code: str | None = Field(default=None, max_length=16)
    district: str | None = Field(default=None, max_length=120)
    annual_income_inr: int | None = None
    bpl_status: bool | None = None
    disability_percent: int | None = None
    gender: str | None = Field(default=None, max_length=32)
    is_widow: bool | None = None
    has_other_pension: bool | None = None
    available_document_categories: list[str] = Field(default_factory=list)


class EvaluatedRuleExplanation(BaseSchema):
    """Human-readable explanation of one rule outcome."""

    rule_id: str
    field: str
    label: str
    source: str
    mandatory: bool
    outcome: Literal["MATCHED", "UNMET", "MISSING_INPUT"]
    explanation: str


class EligibilityEvaluationResponse(BaseSchema):
    """Explainable evaluation result persisted with rule version and UTC timestamp."""

    id: UUID
    elder_id: UUID
    scheme_id: UUID
    scheme_title: str
    evaluated_by_user_id: UUID
    rule_version: str
    result_status: EligibilityResultStatus
    input_snapshot: dict[str, Any]
    matched_rules: list[dict[str, Any]]
    unmet_rules: list[dict[str, Any]]
    missing_inputs: list[str]
    missing_documents: list[str]
    contradictions: list[str]
    rule_sources: list[str]
    disclaimer: str
    evaluated_at: datetime
    created_at: datetime


class ApplicationCreateRequest(BaseSchema):
    """Create a guided benefit application record."""

    scheme_id: UUID
    eligibility_evaluation_id: UUID | None = None
    applicant_snapshot: dict[str, Any] = Field(default_factory=dict)
    submission_mode: SubmissionMode = "GUIDED_MANUAL"
    document_ids: list[UUID] = Field(default_factory=list)
    next_followup_at: datetime | None = None
    notes: str | None = Field(default=None, max_length=400)


class ApplicationUpdateRequest(BaseSchema):
    """Update draft or application status through guided workflow transitions."""

    status: ApplicationStatus | None = None
    applicant_snapshot: dict[str, Any] | None = None
    submission_mode: SubmissionMode | None = None
    external_reference_number: str | None = Field(default=None, max_length=120)
    next_followup_at: datetime | None = None
    notes: str | None = Field(default=None, max_length=400)

    @model_validator(mode="after")
    def strip_reference(self) -> "ApplicationUpdateRequest":
        if self.external_reference_number is not None:
            self.external_reference_number = self.external_reference_number.strip() or None
        return self


class AttachApplicationDocumentRequest(BaseSchema):
    """Attach an existing vault document owned by the same elder to an application."""

    document_id: UUID
    required_category: DocumentCategory | None = None
    notes: str | None = Field(default=None, max_length=300)


class ApplicationDocumentResponse(BaseSchema):
    """Document attached to a benefit application."""

    id: UUID
    application_id: UUID
    document_id: UUID
    elder_id: UUID
    required_category: str | None = None
    attached_by_user_id: UUID
    notes: str | None = None
    document_title: str | None = None
    document_category: str | None = None
    created_at: datetime


class ApplicationStatusHistoryResponse(BaseSchema):
    """Immutable status transition event."""

    id: UUID
    application_id: UUID
    elder_id: UUID
    changed_by_user_id: UUID
    from_status: str | None = None
    to_status: str
    notes: str | None = None
    created_at: datetime


class ApplicationResponse(BaseSchema):
    """Guided benefit application summary and portal guidance."""

    id: UUID
    elder_id: UUID
    scheme_id: UUID
    scheme_title: str | None = None
    eligibility_evaluation_id: UUID | None = None
    created_by_user_id: UUID
    status: ApplicationStatus
    applicant_snapshot: dict[str, Any]
    submission_mode: SubmissionMode
    official_portal_url: str | None = None
    manual_submission_notice: str
    external_reference_number: str | None = None
    submitted_at: datetime | None = None
    last_status_changed_at: datetime | None = None
    next_followup_at: datetime | None = None
    attached_documents: list[ApplicationDocumentResponse] = Field(default_factory=list)
    history: list[ApplicationStatusHistoryResponse] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime
