"""Business logic for medications, schedules, logs, appointments, follow-ups, and care tasks."""

from datetime import UTC, datetime, timedelta
from uuid import UUID

from redis.asyncio import Redis
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AppError
from app.core.security import AuthenticatedPrincipal, Permission
from app.models.care import (
    Appointment,
    CareTask,
    HealthFollowup,
    Medication,
    MedicationLog,
    MedicationSchedule,
)
from app.repositories.care_repo import CareRepository
from app.repositories.identity_repo import IdentityRepository
from app.schemas.care import (
    AppointmentCreateRequest,
    AppointmentResponse,
    AppointmentUpdateRequest,
    CareOverviewResponse,
    CareTaskAssignRequest,
    CareTaskCreateRequest,
    CareTaskResponse,
    CareTaskStatusRequest,
    CareTaskUpdateRequest,
    HealthFollowupCreateRequest,
    HealthFollowupResponse,
    HealthFollowupUpdateRequest,
    MedicationCreateRequest,
    MedicationLogCreateRequest,
    MedicationLogResponse,
    MedicationLogUpdateRequest,
    MedicationResponse,
    MedicationScheduleCreateRequest,
    MedicationScheduleResponse,
    MedicationScheduleUpdateRequest,
    MedicationUpdateRequest,
    RecurrenceConfig,
    ReminderSyncRequest,
    ReminderSyncResponse,
    ScheduledOccurrenceResponse,
    _validate_schedule_semantics,
)
from app.services.authorization_service import require_elder_permission, resolve_elder_access
from app.services.reminder_service import (
    _as_utc,
    cancel_pending_reminders_for_resource,
    generate_schedule_occurrences,
    sync_elder_reminders_and_missed,
    to_reminder_response,
)


def _to_medication_response(med: Medication) -> MedicationResponse:
    return MedicationResponse(
        id=med.id,
        elder_id=med.elder_id,
        name=med.name,
        description=med.description,
        dosage=med.dosage,
        dosage_unit=med.dosage_unit,
        instructions=med.instructions,
        prescribed_by=med.prescribed_by,
        start_date=med.start_date,
        end_date=med.end_date,
        status=med.status,  # type: ignore[arg-type]
        created_by_user_id=med.created_by_user_id,
        created_at=_as_utc(med.created_at),
        updated_at=_as_utc(med.updated_at),
    )


def _to_schedule_response(sched: MedicationSchedule) -> MedicationScheduleResponse:
    return MedicationScheduleResponse(
        id=sched.id,
        medication_id=sched.medication_id,
        elder_id=sched.elder_id,
        schedule_type=sched.schedule_type,  # type: ignore[arg-type]
        scheduled_time=sched.scheduled_time,
        recurrence_config=RecurrenceConfig.model_validate(sched.recurrence_config or {}),
        timezone=sched.timezone,
        start_date=sched.start_date,
        end_date=sched.end_date,
        is_active=sched.is_active,
        created_by_user_id=sched.created_by_user_id,
        created_at=_as_utc(sched.created_at),
        updated_at=_as_utc(sched.updated_at),
    )


def _to_log_response(log: MedicationLog) -> MedicationLogResponse:
    return MedicationLogResponse(
        id=log.id,
        elder_id=log.elder_id,
        medication_id=log.medication_id,
        schedule_id=log.schedule_id,
        scheduled_for=_as_utc(log.scheduled_for),
        recorded_at=_as_utc(log.recorded_at),
        status=log.status,  # type: ignore[arg-type]
        recorded_by_user_id=log.recorded_by_user_id,
        is_auto_detected=log.recorded_by_user_id is None and log.status == "MISSED",
        notes=log.notes,
        created_at=_as_utc(log.created_at),
    )


def _to_appointment_response(appt: Appointment) -> AppointmentResponse:
    return AppointmentResponse(
        id=appt.id,
        elder_id=appt.elder_id,
        title=appt.title,
        doctor_name=appt.doctor_name,
        hospital_or_clinic=appt.hospital_or_clinic,
        appointment_type=appt.appointment_type,
        scheduled_at=_as_utc(appt.scheduled_at),
        timezone=appt.timezone,
        location=appt.location,
        notes=appt.notes,
        status=appt.status,  # type: ignore[arg-type]
        created_by_user_id=appt.created_by_user_id,
        created_at=_as_utc(appt.created_at),
        updated_at=_as_utc(appt.updated_at),
    )


def _to_followup_response(fu: HealthFollowup) -> HealthFollowupResponse:
    return HealthFollowupResponse(
        id=fu.id,
        elder_id=fu.elder_id,
        title=fu.title,
        description=fu.description,
        due_at=_as_utc(fu.due_at),
        timezone=fu.timezone,
        status=fu.status,  # type: ignore[arg-type]
        related_appointment_id=fu.related_appointment_id,
        created_by_user_id=fu.created_by_user_id,
        completed_at=_as_utc(fu.completed_at) if fu.completed_at else None,
        created_at=_as_utc(fu.created_at),
        updated_at=_as_utc(fu.updated_at),
    )


def _to_task_response(task: CareTask) -> CareTaskResponse:
    return CareTaskResponse(
        id=task.id,
        elder_id=task.elder_id,
        title=task.title,
        description=task.description,
        category=task.category,
        due_at=_as_utc(task.due_at) if task.due_at else None,
        timezone=task.timezone,
        assigned_to_user_id=task.assigned_to_user_id,
        priority=task.priority,  # type: ignore[arg-type]
        status=task.status,  # type: ignore[arg-type]
        created_by_user_id=task.created_by_user_id,
        completed_by_user_id=task.completed_by_user_id,
        completed_at=_as_utc(task.completed_at) if task.completed_at else None,
        created_at=_as_utc(task.created_at),
        updated_at=_as_utc(task.updated_at),
    )


async def _ensure_valid_assignee(
    identity_repo: IdentityRepository, elder_id: UUID, assignee_user_id: UUID | None
) -> None:
    """Verify assignee belongs to the elder's active care circle."""
    if assignee_user_id is None:
        return
    ctx = await resolve_elder_access(identity_repo, user_id=assignee_user_id, elder_id=elder_id)
    if ctx is None:
        raise AppError(
            "INVALID_ASSIGNEE",
            "Task assignee must hold an active relationship with this elder profile.",
            400,
        )


# ---------------------------------------------------------------------------
# Medications & Schedules & Logs
# ---------------------------------------------------------------------------


async def list_medications(
    session: AsyncSession,
    principal: AuthenticatedPrincipal,
    elder_id: UUID,
    *,
    status: str | None = None,
    limit: int = 50,
    offset: int = 0,
) -> tuple[list[MedicationResponse], int]:
    identity_repo = IdentityRepository(session)
    await require_elder_permission(
        identity_repo, user_id=principal.user_id, elder_id=elder_id, permission=Permission.VIEW_CARE
    )
    items, total = await CareRepository(session).list_medications(
        elder_id, status=status, limit=limit, offset=offset
    )
    return [_to_medication_response(m) for m in items], total


async def create_medication(
    session: AsyncSession,
    principal: AuthenticatedPrincipal,
    elder_id: UUID,
    payload: MedicationCreateRequest,
) -> MedicationResponse:
    identity_repo = IdentityRepository(session)
    await require_elder_permission(
        identity_repo,
        user_id=principal.user_id,
        elder_id=elder_id,
        permission=Permission.MANAGE_CARE,
    )
    care_repo = CareRepository(session)
    med = await care_repo.create_medication(
        elder_id=elder_id,
        name=payload.name.strip(),
        description=payload.description.strip() if payload.description else None,
        dosage=payload.dosage.strip(),
        dosage_unit=payload.dosage_unit.strip() if payload.dosage_unit else None,
        instructions=payload.instructions.strip() if payload.instructions else None,
        prescribed_by=payload.prescribed_by.strip() if payload.prescribed_by else None,
        start_date=payload.start_date,
        end_date=payload.end_date,
        status="ACTIVE",
        created_by_user_id=principal.user_id,
    )
    await identity_repo.append_audit_log(
        actor_user_id=principal.user_id,
        action="MEDICATION_CREATED",
        resource_type="medication",
        resource_id=med.id,
        metadata={"elder_id": str(elder_id), "status": med.status},
    )
    await session.commit()
    await session.refresh(med)
    return _to_medication_response(med)


async def get_medication(
    session: AsyncSession,
    principal: AuthenticatedPrincipal,
    elder_id: UUID,
    medication_id: UUID,
) -> MedicationResponse:
    identity_repo = IdentityRepository(session)
    await require_elder_permission(
        identity_repo, user_id=principal.user_id, elder_id=elder_id, permission=Permission.VIEW_CARE
    )
    med = await CareRepository(session).get_medication(elder_id, medication_id)
    if med is None:
        raise AppError("NOT_FOUND", "Medication record not found.", 404)
    return _to_medication_response(med)


async def update_medication(
    session: AsyncSession,
    principal: AuthenticatedPrincipal,
    elder_id: UUID,
    medication_id: UUID,
    payload: MedicationUpdateRequest,
) -> MedicationResponse:
    identity_repo = IdentityRepository(session)
    await require_elder_permission(
        identity_repo,
        user_id=principal.user_id,
        elder_id=elder_id,
        permission=Permission.MANAGE_CARE,
    )
    care_repo = CareRepository(session)
    med = await care_repo.get_medication(elder_id, medication_id)
    if med is None:
        raise AppError("NOT_FOUND", "Medication record not found.", 404)

    new_start = payload.start_date if payload.start_date is not None else med.start_date
    new_end = payload.end_date if "end_date" in payload.model_fields_set else med.end_date
    if new_end is not None and new_end < new_start:
        raise AppError("INVALID_DATE_RANGE", "End date cannot be earlier than start date.", 422)

    if payload.name is not None:
        med.name = payload.name.strip()
    if "description" in payload.model_fields_set:
        med.description = payload.description.strip() if payload.description else None
    if payload.dosage is not None:
        med.dosage = payload.dosage.strip()
    if "dosage_unit" in payload.model_fields_set:
        med.dosage_unit = payload.dosage_unit.strip() if payload.dosage_unit else None
    if "instructions" in payload.model_fields_set:
        med.instructions = payload.instructions.strip() if payload.instructions else None
    if "prescribed_by" in payload.model_fields_set:
        med.prescribed_by = payload.prescribed_by.strip() if payload.prescribed_by else None
    med.start_date = new_start
    med.end_date = new_end
    if payload.status is not None:
        med.status = payload.status
        if payload.status != "ACTIVE":
            scheds, _ = await care_repo.list_schedules(elder_id, medication_id=med.id)
            for s in scheds:
                await cancel_pending_reminders_for_resource(
                    care_repo,
                    elder_id=elder_id,
                    resource_type="medication_schedule",
                    resource_id=s.id,
                )

    await identity_repo.append_audit_log(
        actor_user_id=principal.user_id,
        action="MEDICATION_UPDATED",
        resource_type="medication",
        resource_id=med.id,
        metadata={"elder_id": str(elder_id), "status": med.status},
    )
    await session.commit()
    await session.refresh(med)
    return _to_medication_response(med)


async def set_medication_status(
    session: AsyncSession,
    principal: AuthenticatedPrincipal,
    elder_id: UUID,
    medication_id: UUID,
    target_status: str,
) -> MedicationResponse:
    identity_repo = IdentityRepository(session)
    await require_elder_permission(
        identity_repo,
        user_id=principal.user_id,
        elder_id=elder_id,
        permission=Permission.MANAGE_CARE,
    )
    care_repo = CareRepository(session)
    med = await care_repo.get_medication(elder_id, medication_id)
    if med is None:
        raise AppError("NOT_FOUND", "Medication record not found.", 404)
    if med.status == "DISCONTINUED":
        raise AppError(
            "INVALID_STATUS_TRANSITION",
            "Discontinued medications cannot be resumed or paused.",
            409,
        )

    med.status = target_status
    if target_status != "ACTIVE":
        scheds, _ = await care_repo.list_schedules(elder_id, medication_id=med.id)
        for s in scheds:
            await cancel_pending_reminders_for_resource(
                care_repo,
                elder_id=elder_id,
                resource_type="medication_schedule",
                resource_id=s.id,
            )

    await identity_repo.append_audit_log(
        actor_user_id=principal.user_id,
        action=f"MEDICATION_{target_status}",
        resource_type="medication",
        resource_id=med.id,
        metadata={"elder_id": str(elder_id), "status": target_status},
    )
    await session.commit()
    await session.refresh(med)
    return _to_medication_response(med)


async def list_medication_schedules(
    session: AsyncSession,
    principal: AuthenticatedPrincipal,
    elder_id: UUID,
    *,
    medication_id: UUID | None = None,
    active_only: bool = False,
    limit: int = 100,
    offset: int = 0,
) -> tuple[list[MedicationScheduleResponse], int]:
    identity_repo = IdentityRepository(session)
    await require_elder_permission(
        identity_repo, user_id=principal.user_id, elder_id=elder_id, permission=Permission.VIEW_CARE
    )
    items, total = await CareRepository(session).list_schedules(
        elder_id, medication_id=medication_id, active_only=active_only, limit=limit, offset=offset
    )
    return [_to_schedule_response(s) for s in items], total


async def create_medication_schedule(
    session: AsyncSession,
    principal: AuthenticatedPrincipal,
    elder_id: UUID,
    payload: MedicationScheduleCreateRequest,
) -> MedicationScheduleResponse:
    identity_repo = IdentityRepository(session)
    await require_elder_permission(
        identity_repo,
        user_id=principal.user_id,
        elder_id=elder_id,
        permission=Permission.MANAGE_CARE,
    )
    care_repo = CareRepository(session)
    med = await care_repo.get_medication(elder_id, payload.medication_id)
    if med is None:
        raise AppError(
            "NOT_FOUND",
            "Medication does not belong to this elder profile.",
            404,
        )

    sched = await care_repo.create_schedule(
        medication_id=med.id,
        elder_id=elder_id,
        schedule_type=payload.schedule_type,
        scheduled_time=payload.scheduled_time,
        recurrence_config=payload.recurrence_config.model_dump(),
        timezone=payload.timezone,
        start_date=payload.start_date,
        end_date=payload.end_date,
        is_active=True,
        created_by_user_id=principal.user_id,
    )
    await identity_repo.append_audit_log(
        actor_user_id=principal.user_id,
        action="MEDICATION_SCHEDULE_CREATED",
        resource_type="medication_schedule",
        resource_id=sched.id,
        metadata={"elder_id": str(elder_id), "schedule_type": sched.schedule_type},
    )
    await session.commit()
    await session.refresh(sched)
    return _to_schedule_response(sched)


async def update_medication_schedule(
    session: AsyncSession,
    principal: AuthenticatedPrincipal,
    elder_id: UUID,
    schedule_id: UUID,
    payload: MedicationScheduleUpdateRequest,
) -> MedicationScheduleResponse:
    identity_repo = IdentityRepository(session)
    await require_elder_permission(
        identity_repo,
        user_id=principal.user_id,
        elder_id=elder_id,
        permission=Permission.MANAGE_CARE,
    )
    care_repo = CareRepository(session)
    sched = await care_repo.get_schedule(elder_id, schedule_id)
    if sched is None:
        raise AppError("NOT_FOUND", "Medication schedule not found.", 404)

    new_type = payload.schedule_type or sched.schedule_type
    new_time = payload.scheduled_time or sched.scheduled_time
    new_cfg = (
        payload.recurrence_config
        if payload.recurrence_config is not None
        else RecurrenceConfig.model_validate(sched.recurrence_config or {})
    )
    new_start = payload.start_date or sched.start_date
    new_end = payload.end_date if "end_date" in payload.model_fields_set else sched.end_date

    try:
        validated_cfg = _validate_schedule_semantics(
            new_type,
            new_time,
            new_cfg,
            new_start,
            new_end,  # type: ignore[arg-type]
        )
    except ValueError as exc:
        raise AppError("INVALID_SCHEDULE", str(exc), 422) from exc

    sched.schedule_type = new_type
    sched.scheduled_time = new_time
    sched.recurrence_config = validated_cfg.model_dump()
    if payload.timezone is not None:
        sched.timezone = payload.timezone
    sched.start_date = new_start
    sched.end_date = new_end
    if payload.is_active is not None:
        sched.is_active = payload.is_active

    await cancel_pending_reminders_for_resource(
        care_repo,
        elder_id=elder_id,
        resource_type="medication_schedule",
        resource_id=sched.id,
    )
    await identity_repo.append_audit_log(
        actor_user_id=principal.user_id,
        action="MEDICATION_SCHEDULE_UPDATED",
        resource_type="medication_schedule",
        resource_id=sched.id,
        metadata={"elder_id": str(elder_id), "is_active": sched.is_active},
    )
    await session.commit()
    await session.refresh(sched)
    return _to_schedule_response(sched)


async def deactivate_medication_schedule(
    session: AsyncSession,
    principal: AuthenticatedPrincipal,
    elder_id: UUID,
    schedule_id: UUID,
) -> MedicationScheduleResponse:
    return await update_medication_schedule(
        session,
        principal,
        elder_id,
        schedule_id,
        MedicationScheduleUpdateRequest(is_active=False),
    )


async def list_medication_logs(
    session: AsyncSession,
    principal: AuthenticatedPrincipal,
    elder_id: UUID,
    *,
    medication_id: UUID | None = None,
    status: str | None = None,
    limit: int = 50,
    offset: int = 0,
) -> tuple[list[MedicationLogResponse], int]:
    identity_repo = IdentityRepository(session)
    await require_elder_permission(
        identity_repo, user_id=principal.user_id, elder_id=elder_id, permission=Permission.VIEW_CARE
    )
    items, total = await CareRepository(session).list_medication_logs(
        elder_id, medication_id=medication_id, status=status, limit=limit, offset=offset
    )
    return [_to_log_response(entry) for entry in items], total


async def record_medication_log(
    session: AsyncSession,
    principal: AuthenticatedPrincipal,
    elder_id: UUID,
    payload: MedicationLogCreateRequest,
) -> MedicationLogResponse:
    identity_repo = IdentityRepository(session)
    await require_elder_permission(
        identity_repo,
        user_id=principal.user_id,
        elder_id=elder_id,
        permission=Permission.MANAGE_CARE,
    )
    care_repo = CareRepository(session)
    med = await care_repo.get_medication(elder_id, payload.medication_id)
    if med is None:
        raise AppError("NOT_FOUND", "Medication does not belong to this elder profile.", 404)

    scheduled_for_utc = _as_utc(payload.scheduled_for)
    if payload.schedule_id is not None:
        sched = await care_repo.get_schedule(elder_id, payload.schedule_id)
        if sched is None or sched.medication_id != med.id:
            raise AppError(
                "INVALID_SCHEDULE_REFERENCE",
                "Medication schedule does not belong to the specified elder and medication.",
                400,
            )
        existing = await care_repo.get_log_by_schedule_occurrence(sched.id, scheduled_for_utc)
        if existing is not None:
            raise AppError(
                "DUPLICATE_MEDICATION_LOG",
                "A dose log already exists for this medication schedule occurrence.",
                409,
            )

    try:
        entry = await care_repo.create_medication_log(
            elder_id=elder_id,
            medication_id=med.id,
            schedule_id=payload.schedule_id,
            scheduled_for=scheduled_for_utc,
            recorded_at=datetime.now(UTC),
            status=payload.status,
            recorded_by_user_id=principal.user_id,
            notes=payload.notes.strip() if payload.notes else None,
        )
    except IntegrityError as exc:
        await session.rollback()
        raise AppError(
            "DUPLICATE_MEDICATION_LOG",
            "A dose log already exists for this medication schedule occurrence.",
            409,
        ) from exc

    await identity_repo.append_audit_log(
        actor_user_id=principal.user_id,
        action="MEDICATION_DOSE_RECORDED",
        resource_type="medication_log",
        resource_id=entry.id,
        metadata={"elder_id": str(elder_id), "status": entry.status},
    )
    await session.commit()
    await session.refresh(entry)
    return _to_log_response(entry)


async def update_medication_log(
    session: AsyncSession,
    principal: AuthenticatedPrincipal,
    elder_id: UUID,
    log_id: UUID,
    payload: MedicationLogUpdateRequest,
) -> MedicationLogResponse:
    identity_repo = IdentityRepository(session)
    await require_elder_permission(
        identity_repo,
        user_id=principal.user_id,
        elder_id=elder_id,
        permission=Permission.MANAGE_CARE,
    )
    care_repo = CareRepository(session)
    entry = await care_repo.get_medication_log(elder_id, log_id)
    if entry is None:
        raise AppError("NOT_FOUND", "Medication log not found.", 404)

    if payload.status is not None:
        entry.status = payload.status
        entry.recorded_by_user_id = principal.user_id
        entry.recorded_at = datetime.now(UTC)
    if "notes" in payload.model_fields_set:
        entry.notes = payload.notes.strip() if payload.notes else None

    await identity_repo.append_audit_log(
        actor_user_id=principal.user_id,
        action="MEDICATION_DOSE_UPDATED",
        resource_type="medication_log",
        resource_id=entry.id,
        metadata={"elder_id": str(elder_id), "status": entry.status},
    )
    await session.commit()
    await session.refresh(entry)
    return _to_log_response(entry)


# ---------------------------------------------------------------------------
# Appointments & Follow-ups
# ---------------------------------------------------------------------------


async def list_appointments(
    session: AsyncSession,
    principal: AuthenticatedPrincipal,
    elder_id: UUID,
    *,
    status: str | None = None,
    limit: int = 50,
    offset: int = 0,
) -> tuple[list[AppointmentResponse], int]:
    identity_repo = IdentityRepository(session)
    await require_elder_permission(
        identity_repo, user_id=principal.user_id, elder_id=elder_id, permission=Permission.VIEW_CARE
    )
    items, total = await CareRepository(session).list_appointments(
        elder_id, status=status, limit=limit, offset=offset
    )
    return [_to_appointment_response(a) for a in items], total


async def create_appointment(
    session: AsyncSession,
    principal: AuthenticatedPrincipal,
    elder_id: UUID,
    payload: AppointmentCreateRequest,
) -> AppointmentResponse:
    identity_repo = IdentityRepository(session)
    await require_elder_permission(
        identity_repo,
        user_id=principal.user_id,
        elder_id=elder_id,
        permission=Permission.MANAGE_CARE,
    )
    appt = await CareRepository(session).create_appointment(
        elder_id=elder_id,
        title=payload.title.strip(),
        doctor_name=payload.doctor_name.strip() if payload.doctor_name else None,
        hospital_or_clinic=(
            payload.hospital_or_clinic.strip() if payload.hospital_or_clinic else None
        ),
        appointment_type=payload.appointment_type.strip(),
        scheduled_at=_as_utc(payload.scheduled_at),
        timezone=payload.timezone,
        location=payload.location.strip() if payload.location else None,
        notes=payload.notes.strip() if payload.notes else None,
        status="SCHEDULED",
        created_by_user_id=principal.user_id,
    )
    await identity_repo.append_audit_log(
        actor_user_id=principal.user_id,
        action="APPOINTMENT_CREATED",
        resource_type="appointment",
        resource_id=appt.id,
        metadata={"elder_id": str(elder_id), "status": appt.status},
    )
    await session.commit()
    await session.refresh(appt)
    return _to_appointment_response(appt)


async def update_appointment(
    session: AsyncSession,
    principal: AuthenticatedPrincipal,
    elder_id: UUID,
    appointment_id: UUID,
    payload: AppointmentUpdateRequest,
) -> AppointmentResponse:
    identity_repo = IdentityRepository(session)
    await require_elder_permission(
        identity_repo,
        user_id=principal.user_id,
        elder_id=elder_id,
        permission=Permission.MANAGE_CARE,
    )
    care_repo = CareRepository(session)
    appt = await care_repo.get_appointment(elder_id, appointment_id)
    if appt is None:
        raise AppError("NOT_FOUND", "Appointment not found.", 404)

    rescheduled_or_inactive = False
    if payload.title is not None:
        appt.title = payload.title.strip()
    if "doctor_name" in payload.model_fields_set:
        appt.doctor_name = payload.doctor_name.strip() if payload.doctor_name else None
    if "hospital_or_clinic" in payload.model_fields_set:
        appt.hospital_or_clinic = (
            payload.hospital_or_clinic.strip() if payload.hospital_or_clinic else None
        )
    if payload.appointment_type is not None:
        appt.appointment_type = payload.appointment_type.strip()
    if payload.scheduled_at is not None:
        appt.scheduled_at = _as_utc(payload.scheduled_at)
        if payload.status is None and appt.status == "SCHEDULED":
            appt.status = "RESCHEDULED"
        rescheduled_or_inactive = True
    if payload.timezone is not None:
        appt.timezone = payload.timezone
    if "location" in payload.model_fields_set:
        appt.location = payload.location.strip() if payload.location else None
    if "notes" in payload.model_fields_set:
        appt.notes = payload.notes.strip() if payload.notes else None
    if payload.status is not None:
        appt.status = payload.status
        if payload.status in ("CANCELLED", "COMPLETED", "RESCHEDULED"):
            rescheduled_or_inactive = True

    if rescheduled_or_inactive:
        await cancel_pending_reminders_for_resource(
            care_repo, elder_id=elder_id, resource_type="appointment", resource_id=appt.id
        )

    await identity_repo.append_audit_log(
        actor_user_id=principal.user_id,
        action="APPOINTMENT_UPDATED",
        resource_type="appointment",
        resource_id=appt.id,
        metadata={"elder_id": str(elder_id), "status": appt.status},
    )
    await session.commit()
    await session.refresh(appt)
    return _to_appointment_response(appt)


async def set_appointment_status(
    session: AsyncSession,
    principal: AuthenticatedPrincipal,
    elder_id: UUID,
    appointment_id: UUID,
    target_status: str,
) -> AppointmentResponse:
    return await update_appointment(
        session,
        principal,
        elder_id,
        appointment_id,
        AppointmentUpdateRequest(status=target_status),  # type: ignore[arg-type]
    )


async def list_followups(
    session: AsyncSession,
    principal: AuthenticatedPrincipal,
    elder_id: UUID,
    *,
    status: str | None = None,
    limit: int = 50,
    offset: int = 0,
) -> tuple[list[HealthFollowupResponse], int]:
    identity_repo = IdentityRepository(session)
    await require_elder_permission(
        identity_repo, user_id=principal.user_id, elder_id=elder_id, permission=Permission.VIEW_CARE
    )
    items, total = await CareRepository(session).list_followups(
        elder_id, status=status, limit=limit, offset=offset
    )
    return [_to_followup_response(f) for f in items], total


async def create_followup(
    session: AsyncSession,
    principal: AuthenticatedPrincipal,
    elder_id: UUID,
    payload: HealthFollowupCreateRequest,
) -> HealthFollowupResponse:
    identity_repo = IdentityRepository(session)
    await require_elder_permission(
        identity_repo,
        user_id=principal.user_id,
        elder_id=elder_id,
        permission=Permission.MANAGE_CARE,
    )
    care_repo = CareRepository(session)
    if payload.related_appointment_id is not None:
        appt = await care_repo.get_appointment(elder_id, payload.related_appointment_id)
        if appt is None:
            raise AppError(
                "NOT_FOUND", "Related appointment does not belong to this elder profile.", 404
            )
    fu = await care_repo.create_followup(
        elder_id=elder_id,
        title=payload.title.strip(),
        description=payload.description.strip(),
        due_at=_as_utc(payload.due_at),
        timezone=payload.timezone,
        status="PENDING",
        related_appointment_id=payload.related_appointment_id,
        created_by_user_id=principal.user_id,
    )
    await identity_repo.append_audit_log(
        actor_user_id=principal.user_id,
        action="FOLLOWUP_CREATED",
        resource_type="health_followup",
        resource_id=fu.id,
        metadata={"elder_id": str(elder_id), "status": fu.status},
    )
    await session.commit()
    await session.refresh(fu)
    return _to_followup_response(fu)


async def update_followup(
    session: AsyncSession,
    principal: AuthenticatedPrincipal,
    elder_id: UUID,
    followup_id: UUID,
    payload: HealthFollowupUpdateRequest,
) -> HealthFollowupResponse:
    identity_repo = IdentityRepository(session)
    await require_elder_permission(
        identity_repo,
        user_id=principal.user_id,
        elder_id=elder_id,
        permission=Permission.MANAGE_CARE,
    )
    care_repo = CareRepository(session)
    fu = await care_repo.get_followup(elder_id, followup_id)
    if fu is None:
        raise AppError("NOT_FOUND", "Health follow-up not found.", 404)

    if payload.related_appointment_id is not None:
        appt = await care_repo.get_appointment(elder_id, payload.related_appointment_id)
        if appt is None:
            raise AppError(
                "NOT_FOUND", "Related appointment does not belong to this elder profile.", 404
            )
        fu.related_appointment_id = appt.id
    elif "related_appointment_id" in payload.model_fields_set:
        fu.related_appointment_id = None

    if payload.title is not None:
        fu.title = payload.title.strip()
    if payload.description is not None:
        fu.description = payload.description.strip()
    if payload.due_at is not None:
        fu.due_at = _as_utc(payload.due_at)
        await cancel_pending_reminders_for_resource(
            care_repo, elder_id=elder_id, resource_type="health_followup", resource_id=fu.id
        )
    if payload.timezone is not None:
        fu.timezone = payload.timezone

    await identity_repo.append_audit_log(
        actor_user_id=principal.user_id,
        action="FOLLOWUP_UPDATED",
        resource_type="health_followup",
        resource_id=fu.id,
        metadata={"elder_id": str(elder_id), "status": fu.status},
    )
    await session.commit()
    await session.refresh(fu)
    return _to_followup_response(fu)


async def transition_followup_status(
    session: AsyncSession,
    principal: AuthenticatedPrincipal,
    elder_id: UUID,
    followup_id: UUID,
    target_status: str,
) -> HealthFollowupResponse:
    identity_repo = IdentityRepository(session)
    await require_elder_permission(
        identity_repo,
        user_id=principal.user_id,
        elder_id=elder_id,
        permission=Permission.MANAGE_CARE,
    )
    care_repo = CareRepository(session)
    fu = await care_repo.get_followup(elder_id, followup_id)
    if fu is None:
        raise AppError("NOT_FOUND", "Health follow-up not found.", 404)
    fu.status = target_status
    fu.completed_at = datetime.now(UTC) if target_status == "COMPLETED" else None
    await cancel_pending_reminders_for_resource(
        care_repo, elder_id=elder_id, resource_type="health_followup", resource_id=fu.id
    )
    await identity_repo.append_audit_log(
        actor_user_id=principal.user_id,
        action=f"FOLLOWUP_{target_status}",
        resource_type="health_followup",
        resource_id=fu.id,
        metadata={"elder_id": str(elder_id), "status": fu.status},
    )
    await session.commit()
    await session.refresh(fu)
    return _to_followup_response(fu)


# ---------------------------------------------------------------------------
# Care Tasks
# ---------------------------------------------------------------------------


async def list_care_tasks(
    session: AsyncSession,
    principal: AuthenticatedPrincipal,
    elder_id: UUID,
    *,
    status: str | None = None,
    assigned_to_user_id: UUID | None = None,
    limit: int = 50,
    offset: int = 0,
) -> tuple[list[CareTaskResponse], int]:
    identity_repo = IdentityRepository(session)
    await require_elder_permission(
        identity_repo, user_id=principal.user_id, elder_id=elder_id, permission=Permission.VIEW_CARE
    )
    items, total = await CareRepository(session).list_care_tasks(
        elder_id,
        status=status,
        assigned_to_user_id=assigned_to_user_id,
        limit=limit,
        offset=offset,
    )
    return [_to_task_response(t) for t in items], total


async def create_care_task(
    session: AsyncSession,
    principal: AuthenticatedPrincipal,
    elder_id: UUID,
    payload: CareTaskCreateRequest,
) -> CareTaskResponse:
    identity_repo = IdentityRepository(session)
    await require_elder_permission(
        identity_repo,
        user_id=principal.user_id,
        elder_id=elder_id,
        permission=Permission.MANAGE_CARE,
    )
    await _ensure_valid_assignee(identity_repo, elder_id, payload.assigned_to_user_id)
    task = await CareRepository(session).create_care_task(
        elder_id=elder_id,
        title=payload.title.strip(),
        description=payload.description.strip() if payload.description else None,
        category=payload.category.strip(),
        due_at=_as_utc(payload.due_at) if payload.due_at else None,
        timezone=payload.timezone,
        assigned_to_user_id=payload.assigned_to_user_id,
        priority=payload.priority,
        status="PENDING",
        created_by_user_id=principal.user_id,
    )
    await identity_repo.append_audit_log(
        actor_user_id=principal.user_id,
        action="CARE_TASK_CREATED",
        resource_type="care_task",
        resource_id=task.id,
        metadata={
            "elder_id": str(elder_id),
            "priority": task.priority,
            "has_assignee": task.assigned_to_user_id is not None,
        },
    )
    await session.commit()
    await session.refresh(task)
    return _to_task_response(task)


async def update_care_task(
    session: AsyncSession,
    principal: AuthenticatedPrincipal,
    elder_id: UUID,
    task_id: UUID,
    payload: CareTaskUpdateRequest,
) -> CareTaskResponse:
    identity_repo = IdentityRepository(session)
    await require_elder_permission(
        identity_repo,
        user_id=principal.user_id,
        elder_id=elder_id,
        permission=Permission.MANAGE_CARE,
    )
    care_repo = CareRepository(session)
    task = await care_repo.get_care_task(elder_id, task_id)
    if task is None:
        raise AppError("NOT_FOUND", "Care task not found.", 404)

    if payload.title is not None:
        task.title = payload.title.strip()
    if "description" in payload.model_fields_set:
        task.description = payload.description.strip() if payload.description else None
    if payload.category is not None:
        task.category = payload.category.strip()
    if "due_at" in payload.model_fields_set:
        task.due_at = _as_utc(payload.due_at) if payload.due_at else None
        await cancel_pending_reminders_for_resource(
            care_repo, elder_id=elder_id, resource_type="care_task", resource_id=task.id
        )
    if payload.timezone is not None:
        task.timezone = payload.timezone
    if payload.priority is not None:
        task.priority = payload.priority

    await identity_repo.append_audit_log(
        actor_user_id=principal.user_id,
        action="CARE_TASK_UPDATED",
        resource_type="care_task",
        resource_id=task.id,
        metadata={"elder_id": str(elder_id), "priority": task.priority},
    )
    await session.commit()
    await session.refresh(task)
    return _to_task_response(task)


async def assign_care_task(
    session: AsyncSession,
    principal: AuthenticatedPrincipal,
    elder_id: UUID,
    task_id: UUID,
    payload: CareTaskAssignRequest,
) -> CareTaskResponse:
    identity_repo = IdentityRepository(session)
    await require_elder_permission(
        identity_repo,
        user_id=principal.user_id,
        elder_id=elder_id,
        permission=Permission.MANAGE_CARE,
    )
    care_repo = CareRepository(session)
    task = await care_repo.get_care_task(elder_id, task_id)
    if task is None:
        raise AppError("NOT_FOUND", "Care task not found.", 404)
    await _ensure_valid_assignee(identity_repo, elder_id, payload.assigned_to_user_id)
    task.assigned_to_user_id = payload.assigned_to_user_id
    await identity_repo.append_audit_log(
        actor_user_id=principal.user_id,
        action="CARE_TASK_ASSIGNED",
        resource_type="care_task",
        resource_id=task.id,
        metadata={
            "elder_id": str(elder_id),
            "has_assignee": payload.assigned_to_user_id is not None,
        },
    )
    await session.commit()
    await session.refresh(task)
    return _to_task_response(task)


async def update_care_task_status(
    session: AsyncSession,
    principal: AuthenticatedPrincipal,
    elder_id: UUID,
    task_id: UUID,
    payload: CareTaskStatusRequest,
) -> CareTaskResponse:
    identity_repo = IdentityRepository(session)
    context = await require_elder_permission(
        identity_repo,
        user_id=principal.user_id,
        elder_id=elder_id,
        permission=Permission.VIEW_CARE,
    )
    care_repo = CareRepository(session)
    task = await care_repo.get_care_task(elder_id, task_id)
    if task is None:
        raise AppError("NOT_FOUND", "Care task not found.", 404)

    has_manage = Permission.MANAGE_CARE in context.permissions
    is_assignee = task.assigned_to_user_id == principal.user_id
    if not has_manage:
        # Assigned VIEW_ONLY members may advance or complete tasks assigned to them.
        if not (is_assignee and payload.status in ("IN_PROGRESS", "COMPLETED")):
            raise AppError(
                "FORBIDDEN",
                "You do not have permission to change this task status.",
                403,
            )

    task.status = payload.status
    if payload.status == "COMPLETED":
        task.completed_by_user_id = principal.user_id
        task.completed_at = datetime.now(UTC)
    else:
        task.completed_by_user_id = None
        task.completed_at = None

    if payload.status in ("COMPLETED", "CANCELLED"):
        await cancel_pending_reminders_for_resource(
            care_repo, elder_id=elder_id, resource_type="care_task", resource_id=task.id
        )

    await identity_repo.append_audit_log(
        actor_user_id=principal.user_id,
        action=f"CARE_TASK_{payload.status}",
        resource_type="care_task",
        resource_id=task.id,
        metadata={"elder_id": str(elder_id), "status": task.status},
    )
    await session.commit()
    await session.refresh(task)
    return _to_task_response(task)


# ---------------------------------------------------------------------------
# Care Overview & Authorized Reminder Sync
# ---------------------------------------------------------------------------


async def trigger_elder_reminder_sync(
    session: AsyncSession,
    principal: AuthenticatedPrincipal,
    elder_id: UUID,
    payload: ReminderSyncRequest,
    *,
    redis_client: Redis | None = None,
) -> ReminderSyncResponse:
    identity_repo = IdentityRepository(session)
    await require_elder_permission(
        identity_repo,
        user_id=principal.user_id,
        elder_id=elder_id,
        permission=Permission.MANAGE_CARE,
    )
    return await sync_elder_reminders_and_missed(
        session,
        elder_id,
        lookahead_hours=payload.lookahead_hours,
        missed_grace_minutes=payload.missed_grace_minutes,
        dispatch_due=payload.dispatch_due,
        redis_client=redis_client,
    )


async def get_elder_care_overview(
    session: AsyncSession,
    principal: AuthenticatedPrincipal,
    elder_id: UUID,
    *,
    now: datetime | None = None,
) -> CareOverviewResponse:
    identity_repo = IdentityRepository(session)
    await require_elder_permission(
        identity_repo, user_id=principal.user_id, elder_id=elder_id, permission=Permission.VIEW_CARE
    )
    care_repo = CareRepository(session)
    current = _as_utc(now or datetime.now(UTC))
    day_start = current.replace(hour=0, minute=0, second=0, microsecond=0)
    day_end = day_start + timedelta(hours=23, minutes=59, seconds=59)

    _, active_meds_total = await care_repo.list_medications(
        elder_id, status="ACTIVE", limit=1, offset=0
    )
    active_schedules = await care_repo.list_active_schedules_with_medication(elder_id)
    logs_in_day = await care_repo.get_logs_in_window(elder_id, day_start, day_end)
    log_by_key = {
        (entry.schedule_id, _as_utc(entry.scheduled_for)): entry
        for entry in logs_in_day
        if entry.schedule_id is not None
    }

    occurrences: list[ScheduledOccurrenceResponse] = []
    for sched in active_schedules:
        med = sched.medication
        for occ in generate_schedule_occurrences(sched, day_start, day_end):
            matched_log = log_by_key.get((sched.id, occ))
            occurrences.append(
                ScheduledOccurrenceResponse(
                    schedule_id=sched.id,
                    medication_id=med.id,
                    medication_name=med.name,
                    dosage=med.dosage,
                    dosage_unit=med.dosage_unit,
                    timezone=sched.timezone,
                    scheduled_for=occ,
                    log=_to_log_response(matched_log) if matched_log else None,
                )
            )
    occurrences.sort(key=lambda o: o.scheduled_for)

    missed_logs, _ = await care_repo.list_medication_logs(
        elder_id, status="MISSED", limit=10, offset=0
    )
    appointments, _ = await care_repo.list_appointments(elder_id, limit=25, offset=0)
    upcoming_appts = [
        _to_appointment_response(a)
        for a in appointments
        if a.status in ("SCHEDULED", "RESCHEDULED")
    ][:10]
    followups, _ = await care_repo.list_followups(elder_id, status="PENDING", limit=10, offset=0)
    tasks, _ = await care_repo.list_care_tasks(elder_id, limit=25, offset=0)
    pending_tasks = [_to_task_response(t) for t in tasks if t.status in ("PENDING", "IN_PROGRESS")][
        :10
    ]
    reminders, _ = await care_repo.list_reminders(elder_id, status="PENDING", limit=10, offset=0)

    return CareOverviewResponse(
        elder_id=elder_id,
        active_medications_count=active_meds_total,
        today_occurrences=occurrences,
        missed_recordings=[_to_log_response(m) for m in missed_logs],
        upcoming_appointments=upcoming_appts,
        pending_followups=[_to_followup_response(f) for f in followups],
        pending_tasks=pending_tasks,
        upcoming_reminders=[to_reminder_response(r) for r in reminders],
    )
