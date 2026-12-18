"""Pydantic v2 schemas for Phase 2 elderly care management, reminders, and notifications."""

import re
from datetime import date, datetime, time
from typing import Generic, Literal, TypeVar
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import Field, field_validator, model_validator

from app.schemas.common import BaseSchema

T = TypeVar("T")

MedicationStatus = Literal["ACTIVE", "PAUSED", "COMPLETED", "DISCONTINUED"]
ScheduleType = Literal["DAILY", "MULTIPLE_DAILY", "WEEKDAYS", "CUSTOM"]
MedicationLogStatus = Literal["TAKEN", "SKIPPED", "MISSED"]
UserLogStatus = Literal["TAKEN", "SKIPPED"]
AppointmentStatus = Literal["SCHEDULED", "COMPLETED", "CANCELLED", "RESCHEDULED"]
FollowupStatus = Literal["PENDING", "COMPLETED", "CANCELLED"]
TaskPriority = Literal["LOW", "NORMAL", "HIGH"]
TaskStatus = Literal["PENDING", "IN_PROGRESS", "COMPLETED", "CANCELLED"]
ReminderType = Literal[
    "MEDICATION",
    "APPOINTMENT",
    "FOLLOWUP",
    "CARE_TASK",
    "MISSED_DOSE",
    "DOCUMENT_EXPIRY",
    "APPLICATION_STATUS",
    "SCHEME_UPDATE",
]
ReminderStatus = Literal["PENDING", "SENT", "FAILED", "CANCELLED"]
DeliveryChannel = Literal["IN_APP", "EMAIL"]

_TIME_RE = re.compile(r"^([01]\d|2[0-3]):([0-5]\d)$")


def _validate_timezone(value: str) -> str:
    """Ensure timezone is a valid IANA ZoneInfo identifier."""
    cleaned = value.strip()
    try:
        ZoneInfo(cleaned)
    except ZoneInfoNotFoundError as exc:
        raise ValueError("Invalid IANA timezone identifier.") from exc
    return cleaned


class PaginatedItems(BaseSchema, Generic[T]):
    """Paginated collection response container."""

    items: list[T]
    total: int
    limit: int
    offset: int


class RecurrenceConfig(BaseSchema):
    """Typed recurrence configuration for medication schedules (never executable)."""

    times: list[str] = Field(default_factory=list, max_length=8)
    weekdays: list[int] = Field(default_factory=list, max_length=7)
    interval_days: int | None = Field(default=None, ge=1, le=365)

    @field_validator("times")
    @classmethod
    def validate_times(cls, values: list[str]) -> list[str]:
        normalized: list[str] = []
        for item in values:
            cleaned = item.strip()
            if not _TIME_RE.match(cleaned):
                raise ValueError("Times must use 24-hour HH:MM format.")
            if cleaned not in normalized:
                normalized.append(cleaned)
        return sorted(normalized)

    @field_validator("weekdays")
    @classmethod
    def validate_weekdays(cls, values: list[int]) -> list[int]:
        for day in values:
            if day < 0 or day > 6:
                raise ValueError("Weekdays must use integers 0 (Mon) through 6 (Sun).")
        return sorted(set(values))


# ---------------------------------------------------------------------------
# Medications
# ---------------------------------------------------------------------------


class MedicationCreateRequest(BaseSchema):
    """Request payload to record a new medication for an elder."""

    name: str = Field(min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=1000)
    dosage: str = Field(min_length=1, max_length=120)
    dosage_unit: str | None = Field(default=None, max_length=64)
    instructions: str | None = Field(default=None, max_length=1000)
    prescribed_by: str | None = Field(default=None, max_length=200)
    start_date: date
    end_date: date | None = None

    @model_validator(mode="after")
    def validate_dates(self) -> "MedicationCreateRequest":
        if self.end_date is not None and self.end_date < self.start_date:
            raise ValueError("End date cannot be earlier than start date.")
        return self


class MedicationUpdateRequest(BaseSchema):
    """Editable medication details."""

    name: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=1000)
    dosage: str | None = Field(default=None, min_length=1, max_length=120)
    dosage_unit: str | None = Field(default=None, max_length=64)
    instructions: str | None = Field(default=None, max_length=1000)
    prescribed_by: str | None = Field(default=None, max_length=200)
    start_date: date | None = None
    end_date: date | None = None
    status: MedicationStatus | None = None

    @model_validator(mode="after")
    def validate_dates(self) -> "MedicationUpdateRequest":
        if self.start_date is not None and self.end_date is not None:
            if self.end_date < self.start_date:
                raise ValueError("End date cannot be earlier than start date.")
        return self


class MedicationResponse(BaseSchema):
    """Serialized medication summary."""

    id: UUID
    elder_id: UUID
    name: str
    description: str | None = None
    dosage: str
    dosage_unit: str | None = None
    instructions: str | None = None
    prescribed_by: str | None = None
    start_date: date
    end_date: date | None = None
    status: MedicationStatus
    created_by_user_id: UUID
    created_at: datetime
    updated_at: datetime


# ---------------------------------------------------------------------------
# Medication Schedules & Logs
# ---------------------------------------------------------------------------


def _validate_schedule_semantics(
    schedule_type: ScheduleType,
    scheduled_time: time,
    recurrence: RecurrenceConfig,
    start_date: date,
    end_date: date | None,
) -> RecurrenceConfig:
    if end_date is not None and end_date < start_date:
        raise ValueError("Schedule end date cannot be earlier than start date.")

    primary_hhmm = scheduled_time.strftime("%H:%M")
    if schedule_type == "DAILY":
        return RecurrenceConfig(times=[primary_hhmm], weekdays=[], interval_days=1)
    if schedule_type == "MULTIPLE_DAILY":
        times = recurrence.times or [primary_hhmm]
        if len(times) < 2:
            raise ValueError("MULTIPLE_DAILY schedules require at least 2 distinct times.")
        return RecurrenceConfig(times=times, weekdays=[], interval_days=1)
    if schedule_type == "WEEKDAYS":
        if not recurrence.weekdays:
            raise ValueError("WEEKDAYS schedules require at least one weekday (0-6).")
        times = recurrence.times or [primary_hhmm]
        return RecurrenceConfig(times=times, weekdays=recurrence.weekdays, interval_days=None)
    # CUSTOM
    interval = recurrence.interval_days
    if interval is None and not recurrence.weekdays:
        raise ValueError("CUSTOM schedules require intervalDays or weekdays.")
    times = recurrence.times or [primary_hhmm]
    return RecurrenceConfig(times=times, weekdays=recurrence.weekdays, interval_days=interval)


class MedicationScheduleCreateRequest(BaseSchema):
    """Request payload to create a schedule for an existing medication."""

    medication_id: UUID
    schedule_type: ScheduleType
    scheduled_time: time
    recurrence_config: RecurrenceConfig = Field(default_factory=RecurrenceConfig)
    timezone: str = Field(default="UTC", min_length=1, max_length=64)
    start_date: date
    end_date: date | None = None

    _check_tz = field_validator("timezone")(_validate_timezone)

    @model_validator(mode="after")
    def validate_schedule(self) -> "MedicationScheduleCreateRequest":
        self.recurrence_config = _validate_schedule_semantics(
            self.schedule_type,
            self.scheduled_time,
            self.recurrence_config,
            self.start_date,
            self.end_date,
        )
        return self


class MedicationScheduleUpdateRequest(BaseSchema):
    """Request payload to update a medication schedule."""

    schedule_type: ScheduleType | None = None
    scheduled_time: time | None = None
    recurrence_config: RecurrenceConfig | None = None
    timezone: str | None = Field(default=None, min_length=1, max_length=64)
    start_date: date | None = None
    end_date: date | None = None
    is_active: bool | None = None

    @field_validator("timezone")
    @classmethod
    def check_optional_tz(cls, value: str | None) -> str | None:
        return _validate_timezone(value) if value is not None else None


class MedicationScheduleResponse(BaseSchema):
    """Serialized medication schedule."""

    id: UUID
    medication_id: UUID
    elder_id: UUID
    schedule_type: ScheduleType
    scheduled_time: time
    recurrence_config: RecurrenceConfig
    timezone: str
    start_date: date
    end_date: date | None = None
    is_active: bool
    created_by_user_id: UUID
    created_at: datetime
    updated_at: datetime


class MedicationLogCreateRequest(BaseSchema):
    """Request payload to record a taken or skipped dose occurrence."""

    medication_id: UUID
    schedule_id: UUID | None = None
    scheduled_for: datetime
    status: UserLogStatus
    notes: str | None = Field(default=None, max_length=1000)


class MedicationLogUpdateRequest(BaseSchema):
    """Request payload to update a dose log status or notes."""

    status: UserLogStatus | None = None
    notes: str | None = Field(default=None, max_length=1000)


class MedicationLogResponse(BaseSchema):
    """Serialized medication dose log distinguishing user actions from system missed alerts."""

    id: UUID
    elder_id: UUID
    medication_id: UUID
    schedule_id: UUID | None = None
    scheduled_for: datetime
    recorded_at: datetime
    status: MedicationLogStatus
    recorded_by_user_id: UUID | None = None
    is_auto_detected: bool = False
    notes: str | None = None
    created_at: datetime


# ---------------------------------------------------------------------------
# Appointments & Health Follow-ups
# ---------------------------------------------------------------------------


class AppointmentCreateRequest(BaseSchema):
    """Request payload to schedule an appointment for an elder."""

    title: str = Field(min_length=2, max_length=200)
    doctor_name: str | None = Field(default=None, max_length=200)
    hospital_or_clinic: str | None = Field(default=None, max_length=200)
    appointment_type: str = Field(min_length=2, max_length=64)
    scheduled_at: datetime
    timezone: str = Field(default="UTC", min_length=1, max_length=64)
    location: str | None = Field(default=None, max_length=300)
    notes: str | None = Field(default=None, max_length=1500)

    _check_tz = field_validator("timezone")(_validate_timezone)


class AppointmentUpdateRequest(BaseSchema):
    """Editable appointment details."""

    title: str | None = Field(default=None, min_length=2, max_length=200)
    doctor_name: str | None = Field(default=None, max_length=200)
    hospital_or_clinic: str | None = Field(default=None, max_length=200)
    appointment_type: str | None = Field(default=None, min_length=2, max_length=64)
    scheduled_at: datetime | None = None
    timezone: str | None = Field(default=None, min_length=1, max_length=64)
    location: str | None = Field(default=None, max_length=300)
    notes: str | None = Field(default=None, max_length=1500)
    status: AppointmentStatus | None = None

    @field_validator("timezone")
    @classmethod
    def check_optional_tz(cls, value: str | None) -> str | None:
        return _validate_timezone(value) if value is not None else None


class AppointmentResponse(BaseSchema):
    """Serialized appointment item."""

    id: UUID
    elder_id: UUID
    title: str
    doctor_name: str | None = None
    hospital_or_clinic: str | None = None
    appointment_type: str
    scheduled_at: datetime
    timezone: str
    location: str | None = None
    notes: str | None = None
    status: AppointmentStatus
    created_by_user_id: UUID
    created_at: datetime
    updated_at: datetime


class HealthFollowupCreateRequest(BaseSchema):
    """User-defined follow-up reminder request."""

    title: str = Field(min_length=2, max_length=200)
    description: str = Field(min_length=2, max_length=1500)
    due_at: datetime
    timezone: str = Field(default="UTC", min_length=1, max_length=64)
    related_appointment_id: UUID | None = None

    _check_tz = field_validator("timezone")(_validate_timezone)


class HealthFollowupUpdateRequest(BaseSchema):
    """Editable health follow-up fields."""

    title: str | None = Field(default=None, min_length=2, max_length=200)
    description: str | None = Field(default=None, min_length=2, max_length=1500)
    due_at: datetime | None = None
    timezone: str | None = Field(default=None, min_length=1, max_length=64)
    related_appointment_id: UUID | None = None

    @field_validator("timezone")
    @classmethod
    def check_optional_tz(cls, value: str | None) -> str | None:
        return _validate_timezone(value) if value is not None else None


class HealthFollowupResponse(BaseSchema):
    """Serialized health follow-up."""

    id: UUID
    elder_id: UUID
    title: str
    description: str
    due_at: datetime
    timezone: str
    status: FollowupStatus
    related_appointment_id: UUID | None = None
    created_by_user_id: UUID
    completed_at: datetime | None = None
    created_at: datetime
    updated_at: datetime


# ---------------------------------------------------------------------------
# Care Tasks
# ---------------------------------------------------------------------------


class CareTaskCreateRequest(BaseSchema):
    """Request payload to create a care task for an elder."""

    title: str = Field(min_length=2, max_length=200)
    description: str | None = Field(default=None, max_length=1500)
    category: str = Field(min_length=2, max_length=64)
    due_at: datetime | None = None
    timezone: str = Field(default="UTC", min_length=1, max_length=64)
    assigned_to_user_id: UUID | None = None
    priority: TaskPriority = "NORMAL"

    _check_tz = field_validator("timezone")(_validate_timezone)


class CareTaskUpdateRequest(BaseSchema):
    """Request payload to update care task metadata."""

    title: str | None = Field(default=None, min_length=2, max_length=200)
    description: str | None = Field(default=None, max_length=1500)
    category: str | None = Field(default=None, min_length=2, max_length=64)
    due_at: datetime | None = None
    timezone: str | None = Field(default=None, min_length=1, max_length=64)
    priority: TaskPriority | None = None

    @field_validator("timezone")
    @classmethod
    def check_optional_tz(cls, value: str | None) -> str | None:
        return _validate_timezone(value) if value is not None else None


class CareTaskAssignRequest(BaseSchema):
    """Assign or unassign a care task to an authorized member of the elder's care circle."""

    assigned_to_user_id: UUID | None = None


class CareTaskStatusRequest(BaseSchema):
    """Update a care task lifecycle status."""

    status: TaskStatus


class CareTaskResponse(BaseSchema):
    """Serialized care task."""

    id: UUID
    elder_id: UUID
    title: str
    description: str | None = None
    category: str
    due_at: datetime | None = None
    timezone: str
    assigned_to_user_id: UUID | None = None
    priority: TaskPriority
    status: TaskStatus
    created_by_user_id: UUID
    completed_by_user_id: UUID | None = None
    completed_at: datetime | None = None
    created_at: datetime
    updated_at: datetime


# ---------------------------------------------------------------------------
# Reminders, Notifications, and Care Overview
# ---------------------------------------------------------------------------


class ReminderResponse(BaseSchema):
    """Serialized reminder entry."""

    id: UUID
    elder_id: UUID
    reminder_type: ReminderType
    related_resource_type: str
    related_resource_id: UUID
    scheduled_for: datetime
    timezone: str
    status: ReminderStatus
    delivery_channel: DeliveryChannel
    attempts: int
    next_retry_at: datetime | None = None
    sent_at: datetime | None = None
    created_at: datetime
    updated_at: datetime


class ReminderSyncRequest(BaseSchema):
    """Optional parameters for triggering idempotent reminder generation & missed checks."""

    lookahead_hours: int = Field(default=24, ge=1, le=168)
    missed_grace_minutes: int = Field(default=60, ge=5, le=720)
    dispatch_due: bool = True


class ReminderSyncResponse(BaseSchema):
    """Summary counters produced by reminder generation, missed detection, and dispatch."""

    reminders_created: int
    reminders_cancelled: int
    reminders_dispatched: int
    reminders_failed: int
    missed_logs_recorded: int


class NotificationResponse(BaseSchema):
    """Neutral in-app notification item scoped to the authenticated recipient."""

    id: UUID
    recipient_user_id: UUID
    elder_id: UUID
    notification_type: str
    title: str
    body: str
    related_resource_type: str | None = None
    related_resource_id: UUID | None = None
    read_at: datetime | None = None
    created_at: datetime


class UnreadCountResponse(BaseSchema):
    """Unread notification count for the authenticated user."""

    unread_count: int


class NotificationPreferenceResponse(BaseSchema):
    """User-level reminder and notification preferences."""

    user_id: UUID
    medication_reminders: bool
    appointment_reminders: bool
    task_reminders: bool
    document_expiry_alerts: bool
    application_updates: bool
    scheme_updates: bool
    quiet_hours_start: str | None = None
    quiet_hours_end: str | None = None
    preferred_channel: DeliveryChannel
    updated_at: datetime


class NotificationPreferenceUpdateRequest(BaseSchema):
    """Partial update for user notification preferences."""

    medication_reminders: bool | None = None
    appointment_reminders: bool | None = None
    task_reminders: bool | None = None
    document_expiry_alerts: bool | None = None
    application_updates: bool | None = None
    scheme_updates: bool | None = None
    quiet_hours_start: str | None = Field(default=None, pattern=r"^([01]\d|2[0-3]):([0-5]\d)$")
    quiet_hours_end: str | None = Field(default=None, pattern=r"^([01]\d|2[0-3]):([0-5]\d)$")
    preferred_channel: DeliveryChannel | None = None


class ScheduledOccurrenceResponse(BaseSchema):
    """Resolved schedule occurrence paired with any recorded medication log."""

    schedule_id: UUID
    medication_id: UUID
    medication_name: str
    dosage: str
    dosage_unit: str | None = None
    timezone: str
    scheduled_for: datetime
    log: MedicationLogResponse | None = None


class CareOverviewResponse(BaseSchema):
    """Aggregated non-clinical care overview for an elder dashboard."""

    elder_id: UUID
    active_medications_count: int
    today_occurrences: list[ScheduledOccurrenceResponse]
    missed_recordings: list[MedicationLogResponse]
    upcoming_appointments: list[AppointmentResponse]
    pending_followups: list[HealthFollowupResponse]
    pending_tasks: list[CareTaskResponse]
    upcoming_reminders: list[ReminderResponse]
