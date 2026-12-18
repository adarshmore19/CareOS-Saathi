"""Phase 2 elderly care management REST endpoints scoped under /elders/{elder_id}."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from redis.asyncio import Redis
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import (
    get_app_settings,
    get_current_principal,
    get_db_session,
    get_redis_client,
)
from app.core.config import Settings
from app.core.security import AuthenticatedPrincipal
from app.schemas.care import (
    AppointmentCreateRequest,
    AppointmentResponse,
    AppointmentStatus,
    AppointmentUpdateRequest,
    CareOverviewResponse,
    CareTaskAssignRequest,
    CareTaskCreateRequest,
    CareTaskResponse,
    CareTaskStatusRequest,
    CareTaskUpdateRequest,
    FollowupStatus,
    HealthFollowupCreateRequest,
    HealthFollowupResponse,
    HealthFollowupUpdateRequest,
    MedicationCreateRequest,
    MedicationLogCreateRequest,
    MedicationLogResponse,
    MedicationLogStatus,
    MedicationLogUpdateRequest,
    MedicationResponse,
    MedicationScheduleCreateRequest,
    MedicationScheduleResponse,
    MedicationScheduleUpdateRequest,
    MedicationStatus,
    MedicationUpdateRequest,
    PaginatedItems,
    ReminderResponse,
    ReminderStatus,
    ReminderSyncRequest,
    ReminderSyncResponse,
    TaskStatus,
)
from app.schemas.common import ApiEnvelope
from app.services import care_service, reminder_service
from app.services.health_service import build_api_meta

router = APIRouter(prefix="/elders/{elder_id}", tags=["care"])

LimitQuery = Annotated[int, Query(ge=1, le=200)]
OffsetQuery = Annotated[int, Query(ge=0)]


# ---------------------------------------------------------------------------
# Care Overview & Reminders
# ---------------------------------------------------------------------------


@router.get("/care-overview", response_model=ApiEnvelope[CareOverviewResponse])
async def get_care_overview(
    elder_id: UUID,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[CareOverviewResponse]:
    """Return today's care overview (schedules, alerts, appointments, follow-ups, tasks)."""
    data = await care_service.get_elder_care_overview(session, principal, elder_id)
    return ApiEnvelope(status="success", data=data, meta=build_api_meta(settings))


@router.get("/reminders", response_model=ApiEnvelope[PaginatedItems[ReminderResponse]])
async def list_reminders(
    elder_id: UUID,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
    reminder_status: Annotated[ReminderStatus | None, Query(alias="status")] = None,
    limit: LimitQuery = 50,
    offset: OffsetQuery = 0,
) -> ApiEnvelope[PaginatedItems[ReminderResponse]]:
    """List scheduled and processed reminders for an elder."""
    items, total = await reminder_service.list_elder_reminders(
        session, principal, elder_id, status=reminder_status, limit=limit, offset=offset
    )
    return ApiEnvelope(
        status="success",
        data=PaginatedItems(items=items, total=total, limit=limit, offset=offset),
        meta=build_api_meta(settings),
    )


@router.post("/reminders/sync", response_model=ApiEnvelope[ReminderSyncResponse])
async def sync_reminders(
    elder_id: UUID,
    payload: ReminderSyncRequest,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
    redis_client: Annotated[Redis | None, Depends(get_redis_client)],
) -> ApiEnvelope[ReminderSyncResponse]:
    """Run idempotent reminder generation, missed-dose detection, and due alert dispatch."""
    result = await care_service.trigger_elder_reminder_sync(
        session, principal, elder_id, payload, redis_client=redis_client
    )
    return ApiEnvelope(status="success", data=result, meta=build_api_meta(settings))


# ---------------------------------------------------------------------------
# Medications
# ---------------------------------------------------------------------------


@router.get("/medications", response_model=ApiEnvelope[PaginatedItems[MedicationResponse]])
async def list_medications(
    elder_id: UUID,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
    med_status: Annotated[MedicationStatus | None, Query(alias="status")] = None,
    limit: LimitQuery = 50,
    offset: OffsetQuery = 0,
) -> ApiEnvelope[PaginatedItems[MedicationResponse]]:
    """List medication records for an authorized elder."""
    items, total = await care_service.list_medications(
        session, principal, elder_id, status=med_status, limit=limit, offset=offset
    )
    return ApiEnvelope(
        status="success",
        data=PaginatedItems(items=items, total=total, limit=limit, offset=offset),
        meta=build_api_meta(settings),
    )


@router.post(
    "/medications",
    response_model=ApiEnvelope[MedicationResponse],
    status_code=status.HTTP_201_CREATED,
)
async def create_medication(
    elder_id: UUID,
    payload: MedicationCreateRequest,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[MedicationResponse]:
    """Create a user-entered medication record."""
    data = await care_service.create_medication(session, principal, elder_id, payload)
    return ApiEnvelope(status="success", data=data, meta=build_api_meta(settings))


@router.get("/medications/{medication_id}", response_model=ApiEnvelope[MedicationResponse])
async def get_medication(
    elder_id: UUID,
    medication_id: UUID,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[MedicationResponse]:
    """Get details for a specific medication belonging to the elder."""
    data = await care_service.get_medication(session, principal, elder_id, medication_id)
    return ApiEnvelope(status="success", data=data, meta=build_api_meta(settings))


@router.patch("/medications/{medication_id}", response_model=ApiEnvelope[MedicationResponse])
async def update_medication(
    elder_id: UUID,
    medication_id: UUID,
    payload: MedicationUpdateRequest,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[MedicationResponse]:
    """Update medication fields or status."""
    data = await care_service.update_medication(
        session, principal, elder_id, medication_id, payload
    )
    return ApiEnvelope(status="success", data=data, meta=build_api_meta(settings))


@router.post("/medications/{medication_id}/pause", response_model=ApiEnvelope[MedicationResponse])
async def pause_medication(
    elder_id: UUID,
    medication_id: UUID,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[MedicationResponse]:
    """Pause an active medication and cancel its pending reminders."""
    data = await care_service.set_medication_status(
        session, principal, elder_id, medication_id, "PAUSED"
    )
    return ApiEnvelope(status="success", data=data, meta=build_api_meta(settings))


@router.post("/medications/{medication_id}/resume", response_model=ApiEnvelope[MedicationResponse])
async def resume_medication(
    elder_id: UUID,
    medication_id: UUID,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[MedicationResponse]:
    """Resume a paused medication."""
    data = await care_service.set_medication_status(
        session, principal, elder_id, medication_id, "ACTIVE"
    )
    return ApiEnvelope(status="success", data=data, meta=build_api_meta(settings))


# ---------------------------------------------------------------------------
# Medication Schedules & Logs
# ---------------------------------------------------------------------------


@router.get(
    "/medication-schedules",
    response_model=ApiEnvelope[PaginatedItems[MedicationScheduleResponse]],
)
async def list_medication_schedules(
    elder_id: UUID,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
    medication_id: UUID | None = None,
    active_only: bool = False,
    limit: LimitQuery = 100,
    offset: OffsetQuery = 0,
) -> ApiEnvelope[PaginatedItems[MedicationScheduleResponse]]:
    """List medication schedules for an elder."""
    items, total = await care_service.list_medication_schedules(
        session,
        principal,
        elder_id,
        medication_id=medication_id,
        active_only=active_only,
        limit=limit,
        offset=offset,
    )
    return ApiEnvelope(
        status="success",
        data=PaginatedItems(items=items, total=total, limit=limit, offset=offset),
        meta=build_api_meta(settings),
    )


@router.post(
    "/medication-schedules",
    response_model=ApiEnvelope[MedicationScheduleResponse],
    status_code=status.HTTP_201_CREATED,
)
async def create_medication_schedule(
    elder_id: UUID,
    payload: MedicationScheduleCreateRequest,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[MedicationScheduleResponse]:
    """Create a validated medication schedule."""
    data = await care_service.create_medication_schedule(session, principal, elder_id, payload)
    return ApiEnvelope(status="success", data=data, meta=build_api_meta(settings))


@router.patch(
    "/medication-schedules/{schedule_id}",
    response_model=ApiEnvelope[MedicationScheduleResponse],
)
async def update_medication_schedule(
    elder_id: UUID,
    schedule_id: UUID,
    payload: MedicationScheduleUpdateRequest,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[MedicationScheduleResponse]:
    """Update medication schedule configuration."""
    data = await care_service.update_medication_schedule(
        session, principal, elder_id, schedule_id, payload
    )
    return ApiEnvelope(status="success", data=data, meta=build_api_meta(settings))


@router.post(
    "/medication-schedules/{schedule_id}/deactivate",
    response_model=ApiEnvelope[MedicationScheduleResponse],
)
async def deactivate_medication_schedule(
    elder_id: UUID,
    schedule_id: UUID,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[MedicationScheduleResponse]:
    """Deactivate a medication schedule and cancel queued reminders."""
    data = await care_service.deactivate_medication_schedule(
        session, principal, elder_id, schedule_id
    )
    return ApiEnvelope(status="success", data=data, meta=build_api_meta(settings))


@router.get("/medication-logs", response_model=ApiEnvelope[PaginatedItems[MedicationLogResponse]])
async def list_medication_logs(
    elder_id: UUID,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
    medication_id: UUID | None = None,
    log_status: Annotated[MedicationLogStatus | None, Query(alias="status")] = None,
    limit: LimitQuery = 50,
    offset: OffsetQuery = 0,
) -> ApiEnvelope[PaginatedItems[MedicationLogResponse]]:
    """List medication adherence and missed-recording logs."""
    items, total = await care_service.list_medication_logs(
        session,
        principal,
        elder_id,
        medication_id=medication_id,
        status=log_status,
        limit=limit,
        offset=offset,
    )
    return ApiEnvelope(
        status="success",
        data=PaginatedItems(items=items, total=total, limit=limit, offset=offset),
        meta=build_api_meta(settings),
    )


@router.post(
    "/medication-logs",
    response_model=ApiEnvelope[MedicationLogResponse],
    status_code=status.HTTP_201_CREATED,
)
async def create_medication_log(
    elder_id: UUID,
    payload: MedicationLogCreateRequest,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[MedicationLogResponse]:
    """Record a dose as TAKEN or SKIPPED (rejects duplicate schedule occurrences)."""
    data = await care_service.record_medication_log(session, principal, elder_id, payload)
    return ApiEnvelope(status="success", data=data, meta=build_api_meta(settings))


@router.patch("/medication-logs/{log_id}", response_model=ApiEnvelope[MedicationLogResponse])
async def update_medication_log(
    elder_id: UUID,
    log_id: UUID,
    payload: MedicationLogUpdateRequest,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[MedicationLogResponse]:
    """Update a recorded medication log entry."""
    data = await care_service.update_medication_log(session, principal, elder_id, log_id, payload)
    return ApiEnvelope(status="success", data=data, meta=build_api_meta(settings))


# ---------------------------------------------------------------------------
# Appointments
# ---------------------------------------------------------------------------


@router.get("/appointments", response_model=ApiEnvelope[PaginatedItems[AppointmentResponse]])
async def list_appointments(
    elder_id: UUID,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
    appt_status: Annotated[AppointmentStatus | None, Query(alias="status")] = None,
    limit: LimitQuery = 50,
    offset: OffsetQuery = 0,
) -> ApiEnvelope[PaginatedItems[AppointmentResponse]]:
    """List appointments for an elder."""
    items, total = await care_service.list_appointments(
        session, principal, elder_id, status=appt_status, limit=limit, offset=offset
    )
    return ApiEnvelope(
        status="success",
        data=PaginatedItems(items=items, total=total, limit=limit, offset=offset),
        meta=build_api_meta(settings),
    )


@router.post(
    "/appointments",
    response_model=ApiEnvelope[AppointmentResponse],
    status_code=status.HTTP_201_CREATED,
)
async def create_appointment(
    elder_id: UUID,
    payload: AppointmentCreateRequest,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[AppointmentResponse]:
    """Create a new appointment."""
    data = await care_service.create_appointment(session, principal, elder_id, payload)
    return ApiEnvelope(status="success", data=data, meta=build_api_meta(settings))


@router.patch("/appointments/{appointment_id}", response_model=ApiEnvelope[AppointmentResponse])
async def update_appointment(
    elder_id: UUID,
    appointment_id: UUID,
    payload: AppointmentUpdateRequest,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[AppointmentResponse]:
    """Update or reschedule an appointment."""
    data = await care_service.update_appointment(
        session, principal, elder_id, appointment_id, payload
    )
    return ApiEnvelope(status="success", data=data, meta=build_api_meta(settings))


@router.post(
    "/appointments/{appointment_id}/cancel",
    response_model=ApiEnvelope[AppointmentResponse],
)
async def cancel_appointment(
    elder_id: UUID,
    appointment_id: UUID,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[AppointmentResponse]:
    """Cancel an appointment and clear its pending reminders."""
    data = await care_service.set_appointment_status(
        session, principal, elder_id, appointment_id, "CANCELLED"
    )
    return ApiEnvelope(status="success", data=data, meta=build_api_meta(settings))


@router.post(
    "/appointments/{appointment_id}/complete",
    response_model=ApiEnvelope[AppointmentResponse],
)
async def complete_appointment(
    elder_id: UUID,
    appointment_id: UUID,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[AppointmentResponse]:
    """Mark an appointment completed."""
    data = await care_service.set_appointment_status(
        session, principal, elder_id, appointment_id, "COMPLETED"
    )
    return ApiEnvelope(status="success", data=data, meta=build_api_meta(settings))


# ---------------------------------------------------------------------------
# Health Follow-ups
# ---------------------------------------------------------------------------


@router.get("/followups", response_model=ApiEnvelope[PaginatedItems[HealthFollowupResponse]])
async def list_followups(
    elder_id: UUID,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
    followup_status: Annotated[FollowupStatus | None, Query(alias="status")] = None,
    limit: LimitQuery = 50,
    offset: OffsetQuery = 0,
) -> ApiEnvelope[PaginatedItems[HealthFollowupResponse]]:
    """List user-defined health follow-ups."""
    items, total = await care_service.list_followups(
        session, principal, elder_id, status=followup_status, limit=limit, offset=offset
    )
    return ApiEnvelope(
        status="success",
        data=PaginatedItems(items=items, total=total, limit=limit, offset=offset),
        meta=build_api_meta(settings),
    )


@router.post(
    "/followups",
    response_model=ApiEnvelope[HealthFollowupResponse],
    status_code=status.HTTP_201_CREATED,
)
async def create_followup(
    elder_id: UUID,
    payload: HealthFollowupCreateRequest,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[HealthFollowupResponse]:
    """Create a health follow-up reminder."""
    data = await care_service.create_followup(session, principal, elder_id, payload)
    return ApiEnvelope(status="success", data=data, meta=build_api_meta(settings))


@router.patch("/followups/{followup_id}", response_model=ApiEnvelope[HealthFollowupResponse])
async def update_followup(
    elder_id: UUID,
    followup_id: UUID,
    payload: HealthFollowupUpdateRequest,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[HealthFollowupResponse]:
    """Update a health follow-up."""
    data = await care_service.update_followup(session, principal, elder_id, followup_id, payload)
    return ApiEnvelope(status="success", data=data, meta=build_api_meta(settings))


@router.post(
    "/followups/{followup_id}/complete",
    response_model=ApiEnvelope[HealthFollowupResponse],
)
async def complete_followup(
    elder_id: UUID,
    followup_id: UUID,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[HealthFollowupResponse]:
    """Mark a health follow-up completed."""
    data = await care_service.transition_followup_status(
        session, principal, elder_id, followup_id, "COMPLETED"
    )
    return ApiEnvelope(status="success", data=data, meta=build_api_meta(settings))


@router.post(
    "/followups/{followup_id}/cancel",
    response_model=ApiEnvelope[HealthFollowupResponse],
)
async def cancel_followup(
    elder_id: UUID,
    followup_id: UUID,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[HealthFollowupResponse]:
    """Cancel a health follow-up."""
    data = await care_service.transition_followup_status(
        session, principal, elder_id, followup_id, "CANCELLED"
    )
    return ApiEnvelope(status="success", data=data, meta=build_api_meta(settings))


# ---------------------------------------------------------------------------
# Care Tasks
# ---------------------------------------------------------------------------


@router.get("/care-tasks", response_model=ApiEnvelope[PaginatedItems[CareTaskResponse]])
async def list_care_tasks(
    elder_id: UUID,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
    task_status: Annotated[TaskStatus | None, Query(alias="status")] = None,
    assigned_to_user_id: UUID | None = None,
    limit: LimitQuery = 50,
    offset: OffsetQuery = 0,
) -> ApiEnvelope[PaginatedItems[CareTaskResponse]]:
    """List care tasks for an elder."""
    items, total = await care_service.list_care_tasks(
        session,
        principal,
        elder_id,
        status=task_status,
        assigned_to_user_id=assigned_to_user_id,
        limit=limit,
        offset=offset,
    )
    return ApiEnvelope(
        status="success",
        data=PaginatedItems(items=items, total=total, limit=limit, offset=offset),
        meta=build_api_meta(settings),
    )


@router.post(
    "/care-tasks",
    response_model=ApiEnvelope[CareTaskResponse],
    status_code=status.HTTP_201_CREATED,
)
async def create_care_task(
    elder_id: UUID,
    payload: CareTaskCreateRequest,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[CareTaskResponse]:
    """Create an assignable care task."""
    data = await care_service.create_care_task(session, principal, elder_id, payload)
    return ApiEnvelope(status="success", data=data, meta=build_api_meta(settings))


@router.patch("/care-tasks/{task_id}", response_model=ApiEnvelope[CareTaskResponse])
async def update_care_task(
    elder_id: UUID,
    task_id: UUID,
    payload: CareTaskUpdateRequest,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[CareTaskResponse]:
    """Update a care task."""
    data = await care_service.update_care_task(session, principal, elder_id, task_id, payload)
    return ApiEnvelope(status="success", data=data, meta=build_api_meta(settings))


@router.post("/care-tasks/{task_id}/assign", response_model=ApiEnvelope[CareTaskResponse])
async def assign_care_task(
    elder_id: UUID,
    task_id: UUID,
    payload: CareTaskAssignRequest,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[CareTaskResponse]:
    """Assign a care task to an active care-circle member."""
    data = await care_service.assign_care_task(session, principal, elder_id, task_id, payload)
    return ApiEnvelope(status="success", data=data, meta=build_api_meta(settings))


@router.post("/care-tasks/{task_id}/status", response_model=ApiEnvelope[CareTaskResponse])
async def change_care_task_status(
    elder_id: UUID,
    task_id: UUID,
    payload: CareTaskStatusRequest,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[CareTaskResponse]:
    """Change care task status (permitted for MANAGE_CARE or the assigned user)."""
    data = await care_service.update_care_task_status(
        session, principal, elder_id, task_id, payload
    )
    return ApiEnvelope(status="success", data=data, meta=build_api_meta(settings))


@router.post("/care-tasks/{task_id}/complete", response_model=ApiEnvelope[CareTaskResponse])
async def complete_care_task(
    elder_id: UUID,
    task_id: UUID,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[CareTaskResponse]:
    """Complete a care task."""
    data = await care_service.update_care_task_status(
        session, principal, elder_id, task_id, CareTaskStatusRequest(status="COMPLETED")
    )
    return ApiEnvelope(status="success", data=data, meta=build_api_meta(settings))
