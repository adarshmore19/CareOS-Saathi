"""Timezone-aware reminder generation, bounded retry dispatch, and missed-recording detection."""

from datetime import UTC, date, datetime, time, timedelta
from uuid import UUID
from zoneinfo import ZoneInfo

import structlog
from redis.asyncio import Redis
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import AuthenticatedPrincipal, Permission
from app.models.care import (
    Medication,
    MedicationLog,
    MedicationSchedule,
    Notification,
    NotificationPreference,
    Reminder,
)
from app.repositories.care_repo import CareRepository
from app.repositories.document_repo import DocumentRepository
from app.repositories.identity_repo import IdentityRepository
from app.repositories.scheme_repo import SchemeRepository
from app.schemas.care import (
    NotificationPreferenceResponse,
    NotificationPreferenceUpdateRequest,
    NotificationResponse,
    ReminderResponse,
    ReminderSyncResponse,
    UnreadCountResponse,
)
from app.services.authorization_service import require_elder_permission

logger = structlog.get_logger(__name__)

MAX_REMINDER_ATTEMPTS = 3
NEUTRAL_REMINDER_TITLE = "Care reminder"
NEUTRAL_REMINDER_BODY = "A care reminder needs attention."
NEUTRAL_MISSED_TITLE = "Care check-in notice"
NEUTRAL_MISSED_BODY = "No dose has been recorded for this scheduled time."
NEUTRAL_DOC_EXPIRY_TITLE = "Document renewal reminder"
NEUTRAL_DOC_EXPIRY_BODY = "An uploaded document needs review for upcoming expiry."
NEUTRAL_APPLICATION_TITLE = "Application follow-up reminder"
NEUTRAL_APPLICATION_BODY = "A benefit application follow-up needs attention."


def _as_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value.astimezone(UTC)


def to_reminder_response(item: Reminder) -> ReminderResponse:
    """Serialize Reminder ORM row without leaking internal error details."""
    return ReminderResponse(
        id=item.id,
        elder_id=item.elder_id,
        reminder_type=item.reminder_type,  # type: ignore[arg-type]
        related_resource_type=item.related_resource_type,
        related_resource_id=item.related_resource_id,
        scheduled_for=_as_utc(item.scheduled_for),
        timezone=item.timezone,
        status=item.status,  # type: ignore[arg-type]
        delivery_channel=item.delivery_channel,  # type: ignore[arg-type]
        attempts=item.attempts,
        next_retry_at=_as_utc(item.next_retry_at) if item.next_retry_at else None,
        sent_at=_as_utc(item.sent_at) if item.sent_at else None,
        created_at=_as_utc(item.created_at),
        updated_at=_as_utc(item.updated_at),
    )


def to_notification_response(item: Notification) -> NotificationResponse:
    """Serialize Notification ORM row."""
    return NotificationResponse(
        id=item.id,
        recipient_user_id=item.recipient_user_id,
        elder_id=item.elder_id,
        notification_type=item.notification_type,
        title=item.title,
        body=item.body,
        related_resource_type=item.related_resource_type,
        related_resource_id=item.related_resource_id,
        read_at=_as_utc(item.read_at) if item.read_at else None,
        created_at=_as_utc(item.created_at),
    )


def generate_schedule_occurrences(
    schedule: MedicationSchedule,
    window_start_utc: datetime,
    window_end_utc: datetime,
) -> list[datetime]:
    """Resolve DST-aware UTC occurrences for a schedule inside [window_start, window_end]."""
    start_utc = _as_utc(window_start_utc)
    end_utc = _as_utc(window_end_utc)
    if end_utc < start_utc or not schedule.is_active:
        return []

    tz = ZoneInfo(schedule.timezone)
    local_start_date = start_utc.astimezone(tz).date()
    local_end_date = end_utc.astimezone(tz).date()

    effective_start = max(schedule.start_date, local_start_date)
    effective_end = min(schedule.end_date, local_end_date) if schedule.end_date else local_end_date
    if effective_end < effective_start:
        return []

    cfg = schedule.recurrence_config or {}
    configured_times = cfg.get("times") or [schedule.scheduled_time.strftime("%H:%M")]
    weekdays = set(cfg.get("weekdays") or [])
    interval_days = cfg.get("interval_days")

    parsed_times: list[time] = []
    for raw in configured_times:
        parts = str(raw).split(":")
        parsed_times.append(time(hour=int(parts[0]), minute=int(parts[1])))

    occurrences: list[datetime] = []
    cursor: date = effective_start
    while cursor <= effective_end:
        matches_day = False
        if schedule.schedule_type in ("DAILY", "MULTIPLE_DAILY"):
            matches_day = True
        elif schedule.schedule_type == "WEEKDAYS":
            matches_day = cursor.weekday() in weekdays
        elif schedule.schedule_type == "CUSTOM":
            day_ok = True if not weekdays else cursor.weekday() in weekdays
            interval_ok = (
                True
                if not interval_days
                else ((cursor - schedule.start_date).days % int(interval_days) == 0)
            )
            matches_day = day_ok and interval_ok

        if matches_day:
            for local_t in parsed_times:
                local_dt = datetime.combine(cursor, local_t, tzinfo=tz)
                utc_dt = local_dt.astimezone(UTC)
                if start_utc <= utc_dt <= end_utc:
                    occurrences.append(utc_dt)
        cursor += timedelta(days=1)

    return sorted(set(occurrences))


async def cancel_pending_reminders_for_resource(
    care_repo: CareRepository,
    *,
    elder_id: UUID,
    resource_type: str,
    resource_id: UUID,
) -> int:
    """Cancel queued reminders when an underlying care resource becomes inactive or rescheduled."""
    pending = await care_repo.list_pending_reminders_for_resource(
        elder_id, resource_type, resource_id
    )
    for item in pending:
        item.status = "CANCELLED"
    if pending:
        await care_repo.session.flush()
    return len(pending)


async def _ensure_idempotent_reminder(
    care_repo: CareRepository,
    *,
    elder_id: UUID,
    reminder_type: str,
    resource_type: str,
    resource_id: UUID,
    scheduled_for: datetime,
    timezone: str,
    idempotency_key: str,
) -> bool:
    existing = await care_repo.get_reminder_by_idempotency_key(idempotency_key)
    if existing is not None:
        return False
    await care_repo.create_reminder(
        elder_id=elder_id,
        reminder_type=reminder_type,
        related_resource_type=resource_type,
        related_resource_id=resource_id,
        scheduled_for=_as_utc(scheduled_for),
        timezone=timezone,
        status="PENDING",
        delivery_channel="IN_APP",
        attempts=0,
        idempotency_key=idempotency_key,
    )
    return True


async def _list_active_recipient_ids(
    identity_repo: IdentityRepository, elder_id: UUID
) -> list[UUID]:
    """Return all user IDs holding an active relationship with `elder_id`."""
    elder = await identity_repo.get_elder_by_id(elder_id)
    if elder is None:
        return []
    recipients: set[UUID] = set()
    if elder.user_id is not None:
        recipients.add(elder.user_id)
    for fm in await identity_repo.list_family_memberships(elder_id):
        if fm.status == "ACTIVE":
            recipients.add(fm.family_user_id)
    for ca in await identity_repo.list_caretaker_assignments(elder_id):
        if ca.status == "ACTIVE":
            recipients.add(ca.caretaker_user_id)
    return sorted(recipients)


async def _acquire_sync_lock(redis_client: Redis | None, elder_id: UUID) -> bool:
    """Best-effort short Redis mutex preventing concurrent duplicate worker syncs."""
    if redis_client is None:
        return True
    try:
        acquired = await redis_client.set(f"careos:reminder_sync:{elder_id}", "1", nx=True, ex=15)
        return bool(acquired)
    except Exception as exc:
        logger.warning("reminder_sync_redis_fallback", error_type=type(exc).__name__)
        return True


async def _release_sync_lock(redis_client: Redis | None, elder_id: UUID) -> None:
    if redis_client is None:
        return
    try:
        await redis_client.delete(f"careos:reminder_sync:{elder_id}")
    except Exception:
        return


async def _is_underlying_resource_active(care_repo: CareRepository, reminder: Reminder) -> bool:
    rtype = reminder.related_resource_type
    rid = reminder.related_resource_id
    if rtype == "medication_schedule":
        sched = await care_repo.get_schedule(reminder.elder_id, rid)
        if sched is None or not sched.is_active:
            return False
        med = await care_repo.get_medication(reminder.elder_id, sched.medication_id)
        return med is not None and med.status == "ACTIVE"
    if rtype == "appointment":
        appt = await care_repo.get_appointment(reminder.elder_id, rid)
        return appt is not None and appt.status in ("SCHEDULED", "RESCHEDULED")
    if rtype == "health_followup":
        followup = await care_repo.get_followup(reminder.elder_id, rid)
        return followup is not None and followup.status == "PENDING"
    if rtype == "care_task":
        task = await care_repo.get_care_task(reminder.elder_id, rid)
        return task is not None and task.status in ("PENDING", "IN_PROGRESS")
    if rtype == "DOCUMENT":
        doc = await DocumentRepository(care_repo.session).get_document(reminder.elder_id, rid)
        return doc is not None and not doc.is_archived
    if rtype == "BENEFIT_APPLICATION":
        app_row = await SchemeRepository(care_repo.session).get_application(reminder.elder_id, rid)
        return app_row is not None and app_row.status not in ("APPROVED", "REJECTED", "WITHDRAWN")
    return True


async def is_notification_allowed_for_user(
    care_repo: CareRepository, user_id: UUID, reminder_type: str
) -> bool:
    """Respect user notification category preferences cleanly."""
    pref: NotificationPreference | None = await care_repo.get_notification_preference(user_id)
    if pref is None:
        return True
    mapping = {
        "MEDICATION": pref.medication_reminders,
        "MISSED_DOSE": pref.medication_reminders,
        "APPOINTMENT": pref.appointment_reminders,
        "FOLLOWUP": pref.appointment_reminders,
        "CARE_TASK": pref.task_reminders,
        "DOCUMENT_EXPIRY": pref.document_expiry_alerts,
        "APPLICATION_STATUS": pref.application_updates,
        "SCHEME_UPDATE": pref.scheme_updates,
    }
    return mapping.get(reminder_type, True)


async def sync_elder_reminders_and_missed(
    session: AsyncSession,
    elder_id: UUID,
    *,
    now: datetime | None = None,
    lookahead_hours: int = 24,
    missed_grace_minutes: int = 60,
    dispatch_due: bool = True,
    redis_client: Redis | None = None,
    simulate_delivery_failure: bool = False,
) -> ReminderSyncResponse:
    """Idempotently create reminders, detect missed recordings, and dispatch due alerts."""
    current = _as_utc(now or datetime.now(UTC))
    identity_repo = IdentityRepository(session)
    care_repo = CareRepository(session)

    await _acquire_sync_lock(redis_client, elder_id)
    created_count = 0
    cancelled_count = 0
    dispatched_count = 0
    failed_count = 0
    missed_count = 0

    try:
        lookahead_end = current + timedelta(hours=lookahead_hours)
        lookback_start = current - timedelta(hours=24)

        # 1. Cancel pending reminders if underlying medication became paused/inactive/stopped
        all_meds, _ = await care_repo.list_medications(elder_id, limit=200, offset=0)
        meds_by_id: dict[UUID, Medication] = {m.id: m for m in all_meds}
        all_schedules, _ = await care_repo.list_schedules(elder_id, limit=500, offset=0)
        for sched in all_schedules:
            med = meds_by_id.get(sched.medication_id)
            if not sched.is_active or med is None or med.status != "ACTIVE":
                cancelled_count += await cancel_pending_reminders_for_resource(
                    care_repo,
                    elder_id=elder_id,
                    resource_type="medication_schedule",
                    resource_id=sched.id,
                )

        # 2. Generate idempotent medication schedule reminders + detect missed recordings
        active_schedules = [
            s
            for s in all_schedules
            if s.is_active
            and (m := meds_by_id.get(s.medication_id)) is not None
            and m.status == "ACTIVE"
        ]
        for sched in active_schedules:
            upcoming_times = generate_schedule_occurrences(sched, current, lookahead_end)
            for occ in upcoming_times:
                key = f"MED:{sched.id}:{occ.isoformat()}"
                if await _ensure_idempotent_reminder(
                    care_repo,
                    elder_id=elder_id,
                    reminder_type="MEDICATION",
                    resource_type="medication_schedule",
                    resource_id=sched.id,
                    scheduled_for=occ,
                    timezone=sched.timezone,
                    idempotency_key=key,
                ):
                    created_count += 1

            grace_cutoff = current - timedelta(minutes=missed_grace_minutes)
            if grace_cutoff >= lookback_start:
                past_due_times = generate_schedule_occurrences(sched, lookback_start, grace_cutoff)
                for occ in past_due_times:
                    existing_log = await care_repo.get_log_by_schedule_occurrence(sched.id, occ)
                    if existing_log is None:
                        missed_log: MedicationLog = await care_repo.create_medication_log(
                            elder_id=elder_id,
                            medication_id=sched.medication_id,
                            schedule_id=sched.id,
                            scheduled_for=occ,
                            recorded_at=current,
                            status="MISSED",
                            recorded_by_user_id=None,
                            notes=NEUTRAL_MISSED_BODY,
                        )
                        missed_count += 1
                        missed_key = f"MISSED_DOSE:{sched.id}:{occ.isoformat()}"
                        if await _ensure_idempotent_reminder(
                            care_repo,
                            elder_id=elder_id,
                            reminder_type="MISSED_DOSE",
                            resource_type="medication_log",
                            resource_id=missed_log.id,
                            scheduled_for=current,
                            timezone=sched.timezone,
                            idempotency_key=missed_key,
                        ):
                            created_count += 1

        # 3. Appointments, health follow-ups, and care tasks reminders
        appointments, _ = await care_repo.list_appointments(elder_id, limit=200, offset=0)
        for appt in appointments:
            appt_dt = _as_utc(appt.scheduled_at)
            if appt.status in ("CANCELLED", "COMPLETED"):
                cancelled_count += await cancel_pending_reminders_for_resource(
                    care_repo,
                    elder_id=elder_id,
                    resource_type="appointment",
                    resource_id=appt.id,
                )
            elif (
                appt.status in ("SCHEDULED", "RESCHEDULED") and current <= appt_dt <= lookahead_end
            ):
                remind_at = max(current, appt_dt - timedelta(hours=2))
                key = f"APPT:{appt.id}:{appt_dt.isoformat()}"
                if await _ensure_idempotent_reminder(
                    care_repo,
                    elder_id=elder_id,
                    reminder_type="APPOINTMENT",
                    resource_type="appointment",
                    resource_id=appt.id,
                    scheduled_for=remind_at,
                    timezone=appt.timezone,
                    idempotency_key=key,
                ):
                    created_count += 1

        followups, _ = await care_repo.list_followups(elder_id, limit=200, offset=0)
        for fu in followups:
            due_dt = _as_utc(fu.due_at)
            if fu.status != "PENDING":
                cancelled_count += await cancel_pending_reminders_for_resource(
                    care_repo,
                    elder_id=elder_id,
                    resource_type="health_followup",
                    resource_id=fu.id,
                )
            elif current <= due_dt <= lookahead_end:
                remind_at = max(current, due_dt - timedelta(hours=1))
                key = f"FOLLOWUP:{fu.id}:{due_dt.isoformat()}"
                if await _ensure_idempotent_reminder(
                    care_repo,
                    elder_id=elder_id,
                    reminder_type="FOLLOWUP",
                    resource_type="health_followup",
                    resource_id=fu.id,
                    scheduled_for=remind_at,
                    timezone=fu.timezone,
                    idempotency_key=key,
                ):
                    created_count += 1

        tasks, _ = await care_repo.list_care_tasks(elder_id, limit=200, offset=0)
        for task in tasks:
            if task.status in ("COMPLETED", "CANCELLED"):
                cancelled_count += await cancel_pending_reminders_for_resource(
                    care_repo,
                    elder_id=elder_id,
                    resource_type="care_task",
                    resource_id=task.id,
                )
            elif task.due_at is not None:
                due_dt = _as_utc(task.due_at)
                if current <= due_dt <= lookahead_end:
                    remind_at = max(current, due_dt - timedelta(minutes=30))
                    key = f"TASK:{task.id}:{due_dt.isoformat()}"
                    if await _ensure_idempotent_reminder(
                        care_repo,
                        elder_id=elder_id,
                        reminder_type="CARE_TASK",
                        resource_type="care_task",
                        resource_id=task.id,
                        scheduled_for=remind_at,
                        timezone=task.timezone,
                        idempotency_key=key,
                    ):
                        created_count += 1

        # 4. Dispatch due reminders with bounded retries and neutral notifications
        if dispatch_due:
            recipients = await _list_active_recipient_ids(identity_repo, elder_id)
            due_reminders = await care_repo.list_due_reminders(elder_id, current)
            for rem in due_reminders:
                if not await _is_underlying_resource_active(care_repo, rem):
                    rem.status = "CANCELLED"
                    cancelled_count += 1
                    continue

                if simulate_delivery_failure or not recipients:
                    rem.attempts += 1
                    rem.last_error = "Delivery deferred"
                    if rem.attempts >= MAX_REMINDER_ATTEMPTS:
                        rem.status = "FAILED"
                        rem.next_retry_at = None
                    else:
                        rem.next_retry_at = current + timedelta(minutes=2**rem.attempts)
                    failed_count += 1
                    continue

                is_missed = rem.reminder_type == "MISSED_DOSE"
                if is_missed:
                    title = NEUTRAL_MISSED_TITLE
                    body = NEUTRAL_MISSED_BODY
                elif rem.reminder_type == "DOCUMENT_EXPIRY":
                    title = NEUTRAL_DOC_EXPIRY_TITLE
                    body = NEUTRAL_DOC_EXPIRY_BODY
                elif rem.reminder_type == "APPLICATION_STATUS":
                    title = NEUTRAL_APPLICATION_TITLE
                    body = NEUTRAL_APPLICATION_BODY
                else:
                    title = NEUTRAL_REMINDER_TITLE
                    body = NEUTRAL_REMINDER_BODY
                notif_type = "MISSED_DOSE_ALERT" if is_missed else f"{rem.reminder_type}_REMINDER"
                for recipient_id in recipients:
                    if not await is_notification_allowed_for_user(
                        care_repo, recipient_id, rem.reminder_type
                    ):
                        continue
                    await care_repo.create_notification(
                        recipient_user_id=recipient_id,
                        elder_id=elder_id,
                        notification_type=notif_type,
                        title=title,
                        body=body,
                        related_resource_type=rem.related_resource_type,
                        related_resource_id=rem.related_resource_id,
                    )
                rem.attempts += 1
                rem.status = "SENT"
                rem.sent_at = current
                rem.next_retry_at = None
                rem.last_error = None
                dispatched_count += 1

        await identity_repo.append_audit_log(
            actor_user_id=None,
            action="REMINDER_SYNC_EXECUTED",
            resource_type="elder_profile",
            resource_id=elder_id,
            metadata={
                "reminders_created": created_count,
                "reminders_dispatched": dispatched_count,
                "missed_logs_recorded": missed_count,
            },
        )
        await session.commit()
    finally:
        await _release_sync_lock(redis_client, elder_id)

    return ReminderSyncResponse(
        reminders_created=created_count,
        reminders_cancelled=cancelled_count,
        reminders_dispatched=dispatched_count,
        reminders_failed=failed_count,
        missed_logs_recorded=missed_count,
    )


async def list_elder_reminders(
    session: AsyncSession,
    principal: AuthenticatedPrincipal,
    elder_id: UUID,
    *,
    status: str | None = None,
    limit: int = 50,
    offset: int = 0,
) -> tuple[list[ReminderResponse], int]:
    identity_repo = IdentityRepository(session)
    await require_elder_permission(
        identity_repo,
        user_id=principal.user_id,
        elder_id=elder_id,
        permission=Permission.VIEW_CARE,
    )
    care_repo = CareRepository(session)
    items, total = await care_repo.list_reminders(
        elder_id, status=status, limit=limit, offset=offset
    )
    return [to_reminder_response(r) for r in items], total


async def list_my_notifications(
    session: AsyncSession,
    principal: AuthenticatedPrincipal,
    *,
    unread_only: bool = False,
    limit: int = 50,
    offset: int = 0,
) -> tuple[list[NotificationResponse], int]:
    care_repo = CareRepository(session)
    items, total = await care_repo.list_notifications_for_user(
        principal.user_id, unread_only=unread_only, limit=limit, offset=offset
    )
    return [to_notification_response(n) for n in items], total


async def get_my_unread_count(
    session: AsyncSession, principal: AuthenticatedPrincipal
) -> UnreadCountResponse:
    care_repo = CareRepository(session)
    return UnreadCountResponse(
        unread_count=await care_repo.count_unread_notifications(principal.user_id)
    )


async def mark_notification_read(
    session: AsyncSession,
    principal: AuthenticatedPrincipal,
    notification_id: UUID,
) -> NotificationResponse:
    from app.core.exceptions import AppError

    care_repo = CareRepository(session)
    notif = await care_repo.get_notification_for_user(principal.user_id, notification_id)
    if notif is None:
        raise AppError("NOT_FOUND", "Notification not found.", 404)
    if notif.read_at is None:
        notif.read_at = datetime.now(UTC)
        await session.commit()
        await session.refresh(notif)
    return to_notification_response(notif)


async def mark_all_notifications_read(
    session: AsyncSession, principal: AuthenticatedPrincipal
) -> UnreadCountResponse:
    care_repo = CareRepository(session)
    items, _ = await care_repo.list_notifications_for_user(
        principal.user_id, unread_only=True, limit=200, offset=0
    )
    now = datetime.now(UTC)
    for item in items:
        item.read_at = now
    if items:
        await session.commit()
    return UnreadCountResponse(unread_count=0)


def to_notification_preference_response(
    pref: NotificationPreference,
) -> NotificationPreferenceResponse:
    """Serialize user NotificationPreference row."""
    return NotificationPreferenceResponse(
        user_id=pref.user_id,
        medication_reminders=pref.medication_reminders,
        appointment_reminders=pref.appointment_reminders,
        task_reminders=pref.task_reminders,
        document_expiry_alerts=pref.document_expiry_alerts,
        application_updates=pref.application_updates,
        scheme_updates=pref.scheme_updates,
        quiet_hours_start=pref.quiet_hours_start,
        quiet_hours_end=pref.quiet_hours_end,
        preferred_channel=pref.preferred_channel,  # type: ignore[arg-type]
        updated_at=_as_utc(pref.updated_at),
    )


async def get_my_notification_preferences(
    session: AsyncSession, principal: AuthenticatedPrincipal
) -> NotificationPreferenceResponse:
    """Fetch or lazily initialize user notification preferences."""
    care_repo = CareRepository(session)
    pref = await care_repo.get_or_create_notification_preference(principal.user_id)
    await session.commit()
    return to_notification_preference_response(pref)


async def update_my_notification_preferences(
    session: AsyncSession,
    principal: AuthenticatedPrincipal,
    payload: NotificationPreferenceUpdateRequest,
) -> NotificationPreferenceResponse:
    """Update notification channel and category preferences for the current user."""
    care_repo = CareRepository(session)
    pref = await care_repo.get_or_create_notification_preference(principal.user_id)
    for field_name in (
        "medication_reminders",
        "appointment_reminders",
        "task_reminders",
        "document_expiry_alerts",
        "application_updates",
        "scheme_updates",
        "quiet_hours_start",
        "quiet_hours_end",
        "preferred_channel",
    ):
        val = getattr(payload, field_name)
        if val is not None:
            setattr(pref, field_name, val)
    await session.commit()
    await session.refresh(pref)
    return to_notification_preference_response(pref)
