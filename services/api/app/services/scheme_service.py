"""Business logic for schemes, eligibility evaluation, and guided benefit applications."""

from datetime import UTC, datetime
from uuid import UUID

import structlog
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AppError
from app.models.care import Notification
from app.models.schemes import (
    ApplicationDocument,
    ApplicationStatusHistory,
    BenefitApplication,
    EligibilityEvaluation,
    GovernmentScheme,
    SavedScheme,
)
from app.repositories.care_repo import CareRepository
from app.repositories.document_repo import DocumentRepository
from app.repositories.identity_repo import IdentityRepository
from app.repositories.scheme_repo import SchemeRepository
from app.schemas.schemes import (
    ApplicationCreateRequest,
    ApplicationDocumentResponse,
    ApplicationResponse,
    ApplicationStatusHistoryResponse,
    ApplicationUpdateRequest,
    AttachApplicationDocumentRequest,
    EligibilityEvaluationRequest,
    EligibilityEvaluationResponse,
    SavedSchemeResponse,
    SaveSchemeRequest,
    SchemeCompareResponse,
    SchemeCreateRequest,
    SchemeResponse,
    SchemeUpdateRequest,
)
from app.services.eligibility_service import evaluate_scheme_rules
from app.services.reminder_service import is_notification_allowed_for_user

logger = structlog.get_logger(__name__)

MANUAL_SUBMISSION_NOTICE = (
    "CareOS Saathi does not submit forms directly to government portals unless an official "
    "integration exists. Use the official portal link and guided instructions to submit "
    "your application."
)

NEUTRAL_APPLICATION_TITLE = "Application status notice"
NEUTRAL_APPLICATION_BODY = "A benefit application status was updated."

ALLOWED_APPLICATION_TRANSITIONS: dict[str, frozenset[str]] = {
    "DRAFT": frozenset({"READY_FOR_REVIEW", "SUBMITTED", "WITHDRAWN"}),
    "READY_FOR_REVIEW": frozenset({"DRAFT", "SUBMITTED", "WITHDRAWN"}),
    "SUBMITTED": frozenset(
        {"UNDER_REVIEW", "ADDITIONAL_INFORMATION_REQUIRED", "APPROVED", "REJECTED", "WITHDRAWN"}
    ),
    "UNDER_REVIEW": frozenset(
        {"ADDITIONAL_INFORMATION_REQUIRED", "APPROVED", "REJECTED", "WITHDRAWN"}
    ),
    "ADDITIONAL_INFORMATION_REQUIRED": frozenset({"READY_FOR_REVIEW", "SUBMITTED", "WITHDRAWN"}),
    "APPROVED": frozenset({"WITHDRAWN"}),
    "REJECTED": frozenset({"DRAFT"}),
    "WITHDRAWN": frozenset({"DRAFT"}),
}


def _as_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value.astimezone(UTC)


def to_scheme_response(scheme: GovernmentScheme, *, is_saved: bool = False) -> SchemeResponse:
    """Serialize a GovernmentScheme ORM row."""
    return SchemeResponse(
        id=scheme.id,
        slug=scheme.slug,
        title=scheme.title,
        title_hi=scheme.title_hi,
        title_mr=scheme.title_mr,
        authority=scheme.authority,
        authority_level=scheme.authority_level,  # type: ignore[arg-type]
        state_code=scheme.state_code,
        category=scheme.category,  # type: ignore[arg-type]
        description=scheme.description,
        benefits_summary=scheme.benefits_summary,
        application_process=scheme.application_process,
        official_source_url=scheme.official_source_url,
        required_document_categories=list(scheme.required_document_categories or []),
        eligibility_rules=list(scheme.eligibility_rules or []),
        rule_version=scheme.rule_version,
        is_verified=scheme.is_verified,
        source_type=scheme.source_type,  # type: ignore[arg-type]
        last_verified_at=_as_utc(scheme.last_verified_at) if scheme.last_verified_at else None,
        is_active=scheme.is_active,
        is_saved=is_saved,
        created_at=_as_utc(scheme.created_at),
        updated_at=_as_utc(scheme.updated_at),
    )


def to_evaluation_response(
    evaluation: EligibilityEvaluation, *, scheme_title: str
) -> EligibilityEvaluationResponse:
    """Serialize an EligibilityEvaluation ORM row."""
    return EligibilityEvaluationResponse(
        id=evaluation.id,
        elder_id=evaluation.elder_id,
        scheme_id=evaluation.scheme_id,
        scheme_title=scheme_title,
        evaluated_by_user_id=evaluation.evaluated_by_user_id,
        rule_version=evaluation.rule_version,
        result_status=evaluation.result_status,  # type: ignore[arg-type]
        input_snapshot=dict(evaluation.input_snapshot or {}),
        matched_rules=list(evaluation.matched_rules or []),
        unmet_rules=list(evaluation.unmet_rules or []),
        missing_inputs=list(evaluation.missing_inputs or []),
        missing_documents=list(evaluation.missing_documents or []),
        contradictions=list(evaluation.contradictions or []),
        rule_sources=list(evaluation.rule_sources or []),
        disclaimer=evaluation.disclaimer,
        evaluated_at=_as_utc(evaluation.evaluated_at),
        created_at=_as_utc(evaluation.created_at),
    )


async def _notify_elder_care_circle(
    session: AsyncSession,
    *,
    elder_id: UUID,
    actor_user_id: UUID,
    notification_type: str,
    title: str,
    body: str,
    resource_type: str,
    resource_id: UUID,
) -> None:
    """Deliver neutral in-app updates respecting user notification preferences."""
    identity_repo = IdentityRepository(session)
    elder = await identity_repo.get_elder_by_id(elder_id)
    if elder is None:
        return
    recipients: set[UUID] = set()
    if elder.user_id is not None:
        recipients.add(elder.user_id)
    for member in await identity_repo.list_family_memberships(elder_id):
        if member.status == "ACTIVE":
            recipients.add(member.family_user_id)
    recipients.add(actor_user_id)

    care_repo = CareRepository(session)
    for user_id in recipients:
        if not await is_notification_allowed_for_user(care_repo, user_id, "APPLICATION_STATUS"):
            continue
        session.add(
            Notification(
                recipient_user_id=user_id,
                elder_id=elder_id,
                notification_type=notification_type,
                title=title,
                body=body,
                related_resource_type=resource_type,
                related_resource_id=resource_id,
            )
        )


# ---------------------------------------------------------------------------
# Scheme Discovery, Bookmarking, Comparison & Admin Governance
# ---------------------------------------------------------------------------


async def list_schemes(
    session: AsyncSession,
    *,
    user_id: UUID | None = None,
    category: str | None = None,
    authority_level: str | None = None,
    state_code: str | None = None,
    query: str | None = None,
    include_inactive: bool = False,
) -> list[SchemeResponse]:
    repo = SchemeRepository(session)
    schemes = await repo.list_schemes(
        category=category,
        authority_level=authority_level,
        state_code=state_code,
        query=query,
        include_inactive=include_inactive,
    )
    saved_ids: set[UUID] = set()
    if user_id is not None:
        saved_rows = await repo.list_saved_schemes(user_id)
        saved_ids = {item.scheme_id for item in saved_rows}
    return [to_scheme_response(s, is_saved=s.id in saved_ids) for s in schemes]


async def get_scheme(
    session: AsyncSession, *, scheme_id: UUID, user_id: UUID | None = None
) -> SchemeResponse:
    repo = SchemeRepository(session)
    scheme = await repo.get_scheme_by_id(scheme_id)
    if scheme is None or not scheme.is_active:
        raise AppError("SCHEME_NOT_FOUND", "Government scheme was not found.", 404)
    is_saved = False
    if user_id is not None:
        is_saved = (await repo.get_saved_scheme(user_id, scheme_id)) is not None
    return to_scheme_response(scheme, is_saved=is_saved)


async def compare_schemes(
    session: AsyncSession, *, scheme_ids: list[UUID], user_id: UUID
) -> SchemeCompareResponse:
    if len(scheme_ids) < 2 or len(scheme_ids) > 4:
        raise AppError("INVALID_COMPARE_COUNT", "Select between 2 and 4 schemes to compare.", 422)
    repo = SchemeRepository(session)
    schemes = await repo.get_schemes_by_ids(scheme_ids)
    active = [s for s in schemes if s.is_active]
    saved_ids = {item.scheme_id for item in await repo.list_saved_schemes(user_id)}
    all_docs: list[str] = []
    for scheme in active:
        for cat in scheme.required_document_categories or []:
            if cat not in all_docs:
                all_docs.append(cat)
    return SchemeCompareResponse(
        schemes=[to_scheme_response(s, is_saved=s.id in saved_ids) for s in active],
        all_required_documents=all_docs,
    )


async def save_scheme_for_user(
    session: AsyncSession,
    *,
    user_id: UUID,
    scheme_id: UUID,
    payload: SaveSchemeRequest,
) -> SavedSchemeResponse:
    repo = SchemeRepository(session)
    scheme = await repo.get_scheme_by_id(scheme_id)
    if scheme is None or not scheme.is_active:
        raise AppError("SCHEME_NOT_FOUND", "Government scheme was not found.", 404)

    existing = await repo.get_saved_scheme(user_id, scheme_id)
    if existing is None:
        existing = SavedScheme(
            user_id=user_id,
            elder_id=payload.elder_id,
            scheme_id=scheme_id,
            notes=payload.notes.strip() if payload.notes and payload.notes.strip() else None,
        )
        await repo.add_saved_scheme(existing)
        await session.commit()
    return SavedSchemeResponse(
        id=existing.id,
        user_id=existing.user_id,
        elder_id=existing.elder_id,
        scheme=to_scheme_response(scheme, is_saved=True),
        notes=existing.notes,
        created_at=_as_utc(existing.created_at),
    )


async def list_user_saved_schemes(
    session: AsyncSession, *, user_id: UUID
) -> list[SavedSchemeResponse]:
    repo = SchemeRepository(session)
    saved_rows = await repo.list_saved_schemes(user_id)
    schemes = await repo.get_schemes_by_ids([row.scheme_id for row in saved_rows])
    by_id = {item.id: item for item in schemes}
    results: list[SavedSchemeResponse] = []
    for row in saved_rows:
        scheme = by_id.get(row.scheme_id)
        if scheme is None:
            continue
        results.append(
            SavedSchemeResponse(
                id=row.id,
                user_id=row.user_id,
                elder_id=row.elder_id,
                scheme=to_scheme_response(scheme, is_saved=True),
                notes=row.notes,
                created_at=_as_utc(row.created_at),
            )
        )
    return results


async def unsave_scheme_for_user(session: AsyncSession, *, user_id: UUID, scheme_id: UUID) -> None:
    repo = SchemeRepository(session)
    existing = await repo.get_saved_scheme(user_id, scheme_id)
    if existing is not None:
        await repo.delete_saved_scheme(existing)
        await session.commit()


async def admin_create_scheme(
    session: AsyncSession, *, admin_user_id: UUID, payload: SchemeCreateRequest
) -> SchemeResponse:
    repo = SchemeRepository(session)
    if await repo.get_scheme_by_slug(payload.slug) is not None:
        raise AppError("SCHEME_SLUG_EXISTS", "A scheme with this slug already exists.", 409)
    now = datetime.now(UTC)
    scheme = GovernmentScheme(
        slug=payload.slug,
        title=payload.title.strip(),
        title_hi=payload.title_hi.strip() if payload.title_hi else None,
        title_mr=payload.title_mr.strip() if payload.title_mr else None,
        authority=payload.authority.strip(),
        authority_level=payload.authority_level,
        state_code=payload.state_code.strip().upper() if payload.state_code else None,
        category=payload.category,
        description=payload.description.strip(),
        benefits_summary=payload.benefits_summary.strip(),
        application_process=payload.application_process.strip(),
        official_source_url=str(payload.official_source_url),
        required_document_categories=list(payload.required_document_categories),
        eligibility_rules=[rule.model_dump() for rule in payload.eligibility_rules],
        rule_version=payload.rule_version.strip(),
        is_verified=payload.is_verified,
        source_type=payload.source_type,
        last_verified_at=now if payload.is_verified else None,
        is_active=payload.is_active,
        created_by_user_id=admin_user_id,
    )
    await repo.add_scheme(scheme)
    await IdentityRepository(session).append_audit_log(
        actor_user_id=admin_user_id,
        action="admin.scheme_created",
        resource_type="government_scheme",
        resource_id=scheme.id,
        metadata={"slug": scheme.slug, "is_verified": scheme.is_verified},
    )
    await session.commit()
    await session.refresh(scheme)
    return to_scheme_response(scheme)


async def admin_update_scheme(
    session: AsyncSession,
    *,
    admin_user_id: UUID,
    scheme_id: UUID,
    payload: SchemeUpdateRequest,
) -> SchemeResponse:
    repo = SchemeRepository(session)
    scheme = await repo.get_scheme_by_id(scheme_id)
    if scheme is None:
        raise AppError("SCHEME_NOT_FOUND", "Government scheme was not found.", 404)

    if payload.title is not None:
        scheme.title = payload.title.strip()
    if payload.title_hi is not None:
        scheme.title_hi = payload.title_hi.strip() or None
    if payload.title_mr is not None:
        scheme.title_mr = payload.title_mr.strip() or None
    if payload.authority is not None:
        scheme.authority = payload.authority.strip()
    if payload.authority_level is not None:
        scheme.authority_level = payload.authority_level
    if payload.state_code is not None:
        scheme.state_code = payload.state_code.strip().upper() or None
    if payload.category is not None:
        scheme.category = payload.category
    if payload.description is not None:
        scheme.description = payload.description.strip()
    if payload.benefits_summary is not None:
        scheme.benefits_summary = payload.benefits_summary.strip()
    if payload.application_process is not None:
        scheme.application_process = payload.application_process.strip()
    if payload.official_source_url is not None:
        scheme.official_source_url = str(payload.official_source_url)
    if payload.required_document_categories is not None:
        scheme.required_document_categories = list(payload.required_document_categories)
    if payload.eligibility_rules is not None:
        scheme.eligibility_rules = [rule.model_dump() for rule in payload.eligibility_rules]
    if payload.rule_version is not None:
        scheme.rule_version = payload.rule_version.strip()
    if payload.source_type is not None:
        scheme.source_type = payload.source_type
    if payload.is_verified is not None:
        scheme.is_verified = payload.is_verified
        if payload.is_verified:
            scheme.last_verified_at = datetime.now(UTC)
    if payload.is_active is not None:
        scheme.is_active = payload.is_active

    await IdentityRepository(session).append_audit_log(
        actor_user_id=admin_user_id,
        action="admin.scheme_updated",
        resource_type="government_scheme",
        resource_id=scheme.id,
        metadata={"slug": scheme.slug, "is_active": scheme.is_active},
    )
    await session.commit()
    await session.refresh(scheme)
    return to_scheme_response(scheme)


# ---------------------------------------------------------------------------
# Eligibility Evaluation
# ---------------------------------------------------------------------------


async def evaluate_elder_for_scheme(
    session: AsyncSession,
    *,
    elder_id: UUID,
    scheme_id: UUID,
    actor_user_id: UUID,
    payload: EligibilityEvaluationRequest,
) -> EligibilityEvaluationResponse:
    """Evaluate one scheme independently for an elder and persist an audit-ready snapshot."""
    scheme_repo = SchemeRepository(session)
    scheme = await scheme_repo.get_scheme_by_id(scheme_id)
    if scheme is None or not scheme.is_active:
        raise AppError("SCHEME_NOT_FOUND", "Government scheme was not found.", 404)

    elder = await IdentityRepository(session).get_elder_by_id(elder_id)
    if elder is None:
        raise AppError("ELDER_NOT_FOUND", "Elder profile was not found.", 404)

    uploaded_categories = await DocumentRepository(session).list_document_categories_for_elder(
        elder_id
    )
    raw_inputs = payload.model_dump(exclude_none=False)
    output = evaluate_scheme_rules(
        rules=list(scheme.eligibility_rules or []),
        required_documents=list(scheme.required_document_categories or []),
        raw_inputs=raw_inputs,
        elder_dob=elder.date_of_birth,
        uploaded_document_categories=uploaded_categories,
    )

    now = datetime.now(UTC)
    record = EligibilityEvaluation(
        elder_id=elder_id,
        scheme_id=scheme.id,
        evaluated_by_user_id=actor_user_id,
        rule_version=scheme.rule_version,
        result_status=output.result_status,
        input_snapshot=output.input_snapshot,
        matched_rules=output.matched_rules,
        unmet_rules=output.unmet_rules,
        missing_inputs=output.missing_inputs,
        missing_documents=output.missing_documents,
        contradictions=output.contradictions,
        rule_sources=output.rule_sources,
        disclaimer=output.disclaimer,
        evaluated_at=now,
    )
    await scheme_repo.add_evaluation(record)
    await IdentityRepository(session).append_audit_log(
        actor_user_id=actor_user_id,
        action="scheme.eligibility_evaluated",
        resource_type="eligibility_evaluation",
        resource_id=record.id,
        metadata={
            "elder_id": str(elder_id),
            "scheme_id": str(scheme.id),
            "result_status": record.result_status,
        },
    )
    await session.commit()
    return to_evaluation_response(record, scheme_title=scheme.title)


async def list_elder_evaluations(
    session: AsyncSession, *, elder_id: UUID, scheme_id: UUID | None = None
) -> list[EligibilityEvaluationResponse]:
    repo = SchemeRepository(session)
    rows = await repo.list_evaluations(elder_id, scheme_id=scheme_id)
    schemes = await repo.get_schemes_by_ids(list({row.scheme_id for row in rows}))
    titles = {item.id: item.title for item in schemes}
    return [
        to_evaluation_response(row, scheme_title=titles.get(row.scheme_id, "Government Scheme"))
        for row in rows
    ]


# ---------------------------------------------------------------------------
# Benefit Applications
# ---------------------------------------------------------------------------


async def _hydrate_application(
    session: AsyncSession, app_row: BenefitApplication
) -> ApplicationResponse:
    repo = SchemeRepository(session)
    doc_repo = DocumentRepository(session)
    scheme = await repo.get_scheme_by_id(app_row.scheme_id)
    attached = await repo.list_application_documents(app_row.id)
    history = await repo.list_application_history(app_row.id)

    attached_responses: list[ApplicationDocumentResponse] = []
    for item in attached:
        doc = await doc_repo.get_document(app_row.elder_id, item.document_id)
        attached_responses.append(
            ApplicationDocumentResponse(
                id=item.id,
                application_id=item.application_id,
                document_id=item.document_id,
                elder_id=item.elder_id,
                required_category=item.required_category,
                attached_by_user_id=item.attached_by_user_id,
                notes=item.notes,
                document_title=doc.title if doc else None,
                document_category=doc.category if doc else None,
                created_at=_as_utc(item.created_at),
            )
        )

    history_responses = [
        ApplicationStatusHistoryResponse(
            id=event.id,
            application_id=event.application_id,
            elder_id=event.elder_id,
            changed_by_user_id=event.changed_by_user_id,
            from_status=event.from_status,
            to_status=event.to_status,
            notes=event.notes,
            created_at=_as_utc(event.created_at),
        )
        for event in history
    ]

    return ApplicationResponse(
        id=app_row.id,
        elder_id=app_row.elder_id,
        scheme_id=app_row.scheme_id,
        scheme_title=scheme.title if scheme else None,
        eligibility_evaluation_id=app_row.eligibility_evaluation_id,
        created_by_user_id=app_row.created_by_user_id,
        status=app_row.status,  # type: ignore[arg-type]
        applicant_snapshot=dict(app_row.applicant_snapshot or {}),
        submission_mode=app_row.submission_mode,  # type: ignore[arg-type]
        official_portal_url=app_row.official_portal_url
        or (scheme.official_source_url if scheme else None),
        manual_submission_notice=MANUAL_SUBMISSION_NOTICE,
        external_reference_number=app_row.external_reference_number,
        submitted_at=_as_utc(app_row.submitted_at) if app_row.submitted_at else None,
        last_status_changed_at=(
            _as_utc(app_row.last_status_changed_at) if app_row.last_status_changed_at else None
        ),
        next_followup_at=(_as_utc(app_row.next_followup_at) if app_row.next_followup_at else None),
        attached_documents=attached_responses,
        history=history_responses,
        created_at=_as_utc(app_row.created_at),
        updated_at=_as_utc(app_row.updated_at),
    )


async def list_applications(session: AsyncSession, *, elder_id: UUID) -> list[ApplicationResponse]:
    rows = await SchemeRepository(session).list_applications(elder_id)
    return [await _hydrate_application(session, row) for row in rows]


async def get_application_detail(
    session: AsyncSession, *, elder_id: UUID, application_id: UUID
) -> ApplicationResponse:
    row = await SchemeRepository(session).get_application(elder_id, application_id)
    if row is None:
        raise AppError("APPLICATION_NOT_FOUND", "Benefit application was not found.", 404)
    return await _hydrate_application(session, row)


async def create_application(
    session: AsyncSession,
    *,
    elder_id: UUID,
    actor_user_id: UUID,
    payload: ApplicationCreateRequest,
) -> ApplicationResponse:
    repo = SchemeRepository(session)
    doc_repo = DocumentRepository(session)
    scheme = await repo.get_scheme_by_id(payload.scheme_id)
    if scheme is None or not scheme.is_active:
        raise AppError("SCHEME_NOT_FOUND", "Government scheme was not found.", 404)

    if payload.eligibility_evaluation_id is not None:
        evaluation = await repo.get_evaluation(elder_id, payload.eligibility_evaluation_id)
        if evaluation is None or evaluation.scheme_id != scheme.id:
            raise AppError(
                "EVALUATION_NOT_FOUND",
                "Referenced eligibility evaluation was not found for this elder and scheme.",
                404,
            )

    now = datetime.now(UTC)
    app_row = BenefitApplication(
        elder_id=elder_id,
        scheme_id=scheme.id,
        eligibility_evaluation_id=payload.eligibility_evaluation_id,
        created_by_user_id=actor_user_id,
        status="DRAFT",
        applicant_snapshot=dict(payload.applicant_snapshot),
        submission_mode=payload.submission_mode,
        official_portal_url=scheme.official_source_url,
        last_status_changed_at=now,
        next_followup_at=payload.next_followup_at,
    )
    await repo.add_application(app_row)

    for doc_id in dict.fromkeys(payload.document_ids):
        doc = await doc_repo.get_document(elder_id, doc_id)
        if doc is None:
            raise AppError(
                "DOCUMENT_NOT_FOUND",
                "Only documents belonging to this elder profile may be attached.",
                404,
            )
        await repo.add_application_document(
            ApplicationDocument(
                application_id=app_row.id,
                document_id=doc.id,
                elder_id=elder_id,
                required_category=doc.category,
                attached_by_user_id=actor_user_id,
            )
        )

    await repo.add_application_history(
        ApplicationStatusHistory(
            application_id=app_row.id,
            elder_id=elder_id,
            changed_by_user_id=actor_user_id,
            from_status=None,
            to_status="DRAFT",
            notes=payload.notes.strip()
            if payload.notes and payload.notes.strip()
            else "Draft application created.",
        )
    )
    await IdentityRepository(session).append_audit_log(
        actor_user_id=actor_user_id,
        action="application.created",
        resource_type="benefit_application",
        resource_id=app_row.id,
        metadata={"elder_id": str(elder_id), "scheme_id": str(scheme.id)},
    )
    await session.commit()
    await session.refresh(app_row)
    return await _hydrate_application(session, app_row)


async def update_application(
    session: AsyncSession,
    *,
    elder_id: UUID,
    application_id: UUID,
    actor_user_id: UUID,
    payload: ApplicationUpdateRequest,
) -> ApplicationResponse:
    repo = SchemeRepository(session)
    app_row = await repo.get_application(elder_id, application_id)
    if app_row is None:
        raise AppError("APPLICATION_NOT_FOUND", "Benefit application was not found.", 404)

    now = datetime.now(UTC)
    if payload.applicant_snapshot is not None:
        app_row.applicant_snapshot = dict(payload.applicant_snapshot)
    if payload.submission_mode is not None:
        app_row.submission_mode = payload.submission_mode
    if payload.external_reference_number is not None:
        app_row.external_reference_number = payload.external_reference_number
    if payload.next_followup_at is not None:
        app_row.next_followup_at = payload.next_followup_at

    if payload.status is not None and payload.status != app_row.status:
        allowed = ALLOWED_APPLICATION_TRANSITIONS.get(app_row.status, frozenset())
        if payload.status not in allowed:
            raise AppError(
                "INVALID_APPLICATION_TRANSITION",
                f"Cannot transition application from {app_row.status} to {payload.status}.",
                422,
            )
        previous_status = app_row.status
        app_row.status = payload.status
        app_row.last_status_changed_at = now
        if payload.status == "SUBMITTED" and app_row.submitted_at is None:
            app_row.submitted_at = now

        await repo.add_application_history(
            ApplicationStatusHistory(
                application_id=app_row.id,
                elder_id=elder_id,
                changed_by_user_id=actor_user_id,
                from_status=previous_status,
                to_status=payload.status,
                notes=payload.notes.strip() if payload.notes and payload.notes.strip() else None,
            )
        )
        await _notify_elder_care_circle(
            session,
            elder_id=elder_id,
            actor_user_id=actor_user_id,
            notification_type="APPLICATION_STATUS",
            title=NEUTRAL_APPLICATION_TITLE,
            body=NEUTRAL_APPLICATION_BODY,
            resource_type="BENEFIT_APPLICATION",
            resource_id=app_row.id,
        )

    if app_row.next_followup_at is not None:
        care_repo = CareRepository(session)
        idem = f"app-followup:{app_row.id}:{_as_utc(app_row.next_followup_at).isoformat()}"
        if await care_repo.get_reminder_by_idempotency_key(idem) is None:
            await care_repo.create_reminder(
                elder_id=elder_id,
                reminder_type="APPLICATION_STATUS",
                related_resource_type="BENEFIT_APPLICATION",
                related_resource_id=app_row.id,
                scheduled_for=_as_utc(app_row.next_followup_at),
                timezone="UTC",
                status="PENDING",
                delivery_channel="IN_APP",
                attempts=0,
                idempotency_key=idem,
            )

    await IdentityRepository(session).append_audit_log(
        actor_user_id=actor_user_id,
        action="application.updated",
        resource_type="benefit_application",
        resource_id=app_row.id,
        metadata={"elder_id": str(elder_id), "status": app_row.status},
    )
    await session.commit()
    await session.refresh(app_row)
    return await _hydrate_application(session, app_row)


async def attach_document_to_application(
    session: AsyncSession,
    *,
    elder_id: UUID,
    application_id: UUID,
    actor_user_id: UUID,
    payload: AttachApplicationDocumentRequest,
) -> ApplicationResponse:
    repo = SchemeRepository(session)
    doc_repo = DocumentRepository(session)
    app_row = await repo.get_application(elder_id, application_id)
    if app_row is None:
        raise AppError("APPLICATION_NOT_FOUND", "Benefit application was not found.", 404)
    doc = await doc_repo.get_document(elder_id, payload.document_id)
    if doc is None:
        raise AppError(
            "DOCUMENT_NOT_FOUND",
            "Document was not found for this elder profile.",
            404,
        )
    existing = await repo.get_application_document(application_id, payload.document_id)
    if existing is None:
        await repo.add_application_document(
            ApplicationDocument(
                application_id=application_id,
                document_id=doc.id,
                elder_id=elder_id,
                required_category=payload.required_category or doc.category,
                attached_by_user_id=actor_user_id,
                notes=payload.notes.strip() if payload.notes and payload.notes.strip() else None,
            )
        )
        await IdentityRepository(session).append_audit_log(
            actor_user_id=actor_user_id,
            action="application.document_attached",
            resource_type="benefit_application",
            resource_id=app_row.id,
            metadata={"elder_id": str(elder_id), "document_id": str(doc.id)},
        )
        await session.commit()
    await session.refresh(app_row)
    return await _hydrate_application(session, app_row)
