"""SQLAlchemy ORM models for Phase 2 elderly care management, reminders, and notifications."""

from datetime import UTC, date, datetime, time
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    Time,
    UniqueConstraint,
    Uuid,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin


def _utc_now() -> datetime:
    return datetime.now(UTC)


class Medication(TimestampMixin, Base):
    """Medication record entered or confirmed by an authorized user for an elder."""

    __tablename__ = "medications"
    __table_args__ = (
        CheckConstraint(
            "status IN ('ACTIVE', 'PAUSED', 'COMPLETED', 'DISCONTINUED')",
            name="status_valid",
        ),
        CheckConstraint(
            "end_date IS NULL OR end_date >= start_date",
            name="date_range_valid",
        ),
        Index("ix_medications_elder_status", "elder_id", "status"),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    elder_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("elder_profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    dosage: Mapped[str] = mapped_column(String(120), nullable=False)
    dosage_unit: Mapped[str | None] = mapped_column(String(64), nullable=True)
    instructions: Mapped[str | None] = mapped_column(Text, nullable=True)
    prescribed_by: Mapped[str | None] = mapped_column(String(200), nullable=True)
    start_date: Mapped[date] = mapped_column(Date, nullable=False)
    end_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="ACTIVE", server_default="ACTIVE"
    )
    created_by_user_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("profiles.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )

    schedules: Mapped[list["MedicationSchedule"]] = relationship(
        back_populates="medication", cascade="all, delete-orphan"
    )


class MedicationSchedule(TimestampMixin, Base):
    """Recurring or daily timing schedule linked to a medication."""

    __tablename__ = "medication_schedules"
    __table_args__ = (
        CheckConstraint(
            "schedule_type IN ('DAILY', 'MULTIPLE_DAILY', 'WEEKDAYS', 'CUSTOM')",
            name="schedule_type_valid",
        ),
        CheckConstraint(
            "end_date IS NULL OR end_date >= start_date",
            name="date_range_valid",
        ),
        Index("ix_med_schedules_elder_active", "elder_id", "is_active"),
        Index("ix_med_schedules_med_active", "medication_id", "is_active"),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    medication_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("medications.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    elder_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("elder_profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    schedule_type: Mapped[str] = mapped_column(String(32), nullable=False)
    scheduled_time: Mapped[time] = mapped_column(Time(timezone=False), nullable=False)
    recurrence_config: Mapped[dict[str, Any]] = mapped_column(
        JSON().with_variant(JSONB(), "postgresql"),
        nullable=False,
        default=dict,
    )
    timezone: Mapped[str] = mapped_column(
        String(64), nullable=False, default="UTC", server_default="UTC"
    )
    start_date: Mapped[date] = mapped_column(Date, nullable=False)
    end_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    is_active: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default="true"
    )
    created_by_user_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("profiles.id", ondelete="RESTRICT"),
        nullable=False,
    )

    medication: Mapped[Medication] = relationship(back_populates="schedules")


class MedicationLog(Base):
    """Medication dose log recording user confirmations (TAKEN/SKIPPED) or missed detection."""

    __tablename__ = "medication_logs"
    __table_args__ = (
        UniqueConstraint("schedule_id", "scheduled_for", name="uq_med_log_schedule_occurrence"),
        CheckConstraint(
            "status IN ('TAKEN', 'SKIPPED', 'MISSED')",
            name="status_valid",
        ),
        Index("ix_med_logs_elder_scheduled", "elder_id", "scheduled_for"),
        Index("ix_med_logs_med_scheduled", "medication_id", "scheduled_for"),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    elder_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("elder_profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    medication_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("medications.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    schedule_id: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("medication_schedules.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    scheduled_for: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    recorded_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now, server_default=func.now()
    )
    status: Mapped[str] = mapped_column(String(20), nullable=False)
    recorded_by_user_id: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("profiles.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now, server_default=func.now()
    )


class Appointment(TimestampMixin, Base):
    """Doctor or clinic appointment tracked for an elder profile."""

    __tablename__ = "appointments"
    __table_args__ = (
        CheckConstraint(
            "status IN ('SCHEDULED', 'COMPLETED', 'CANCELLED', 'RESCHEDULED')",
            name="status_valid",
        ),
        Index("ix_appointments_elder_scheduled_status", "elder_id", "scheduled_at", "status"),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    elder_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("elder_profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    doctor_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    hospital_or_clinic: Mapped[str | None] = mapped_column(String(200), nullable=True)
    appointment_type: Mapped[str] = mapped_column(String(64), nullable=False)
    scheduled_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    timezone: Mapped[str] = mapped_column(
        String(64), nullable=False, default="UTC", server_default="UTC"
    )
    location: Mapped[str | None] = mapped_column(String(300), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="SCHEDULED", server_default="SCHEDULED"
    )
    created_by_user_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("profiles.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )


class HealthFollowup(TimestampMixin, Base):
    """User-defined health follow-up reminder (non-clinical administrative tracking)."""

    __tablename__ = "health_followups"
    __table_args__ = (
        CheckConstraint(
            "status IN ('PENDING', 'COMPLETED', 'CANCELLED')",
            name="status_valid",
        ),
        Index("ix_health_followups_elder_due_status", "elder_id", "due_at", "status"),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    elder_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("elder_profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    due_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    timezone: Mapped[str] = mapped_column(
        String(64), nullable=False, default="UTC", server_default="UTC"
    )
    status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="PENDING", server_default="PENDING"
    )
    related_appointment_id: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("appointments.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    created_by_user_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("profiles.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class CareTask(TimestampMixin, Base):
    """Assignable elder care task with priority and completion tracking."""

    __tablename__ = "care_tasks"
    __table_args__ = (
        CheckConstraint(
            "priority IN ('LOW', 'NORMAL', 'HIGH')",
            name="priority_valid",
        ),
        CheckConstraint(
            "status IN ('PENDING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED')",
            name="status_valid",
        ),
        Index("ix_care_tasks_elder_status_due", "elder_id", "status", "due_at"),
        Index("ix_care_tasks_assignee_status", "assigned_to_user_id", "status"),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    elder_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("elder_profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    category: Mapped[str] = mapped_column(String(64), nullable=False)
    due_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    timezone: Mapped[str] = mapped_column(
        String(64), nullable=False, default="UTC", server_default="UTC"
    )
    assigned_to_user_id: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("profiles.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    priority: Mapped[str] = mapped_column(
        String(20), nullable=False, default="NORMAL", server_default="NORMAL"
    )
    status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="PENDING", server_default="PENDING"
    )
    created_by_user_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("profiles.id", ondelete="RESTRICT"),
        nullable=False,
    )
    completed_by_user_id: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("profiles.id", ondelete="SET NULL"),
        nullable=True,
    )
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class Reminder(TimestampMixin, Base):
    """Idempotent scheduled reminder dispatch state with bounded retries."""

    __tablename__ = "reminders"
    __table_args__ = (
        CheckConstraint(
            "reminder_type IN ('MEDICATION', 'APPOINTMENT', 'FOLLOWUP', "
            "'CARE_TASK', 'MISSED_DOSE', 'DOCUMENT_EXPIRY', 'APPLICATION_STATUS', 'SCHEME_UPDATE')",
            name="reminder_type_valid",
        ),
        CheckConstraint(
            "status IN ('PENDING', 'SENT', 'FAILED', 'CANCELLED')",
            name="status_valid",
        ),
        CheckConstraint(
            "delivery_channel IN ('IN_APP', 'EMAIL')",
            name="delivery_channel_valid",
        ),
        CheckConstraint("attempts >= 0", name="attempts_non_negative"),
        Index("ix_reminders_elder_scheduled_status", "elder_id", "scheduled_for", "status"),
        Index("ix_reminders_status_retry", "status", "scheduled_for", "next_retry_at"),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    elder_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("elder_profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    reminder_type: Mapped[str] = mapped_column(String(32), nullable=False)
    related_resource_type: Mapped[str] = mapped_column(String(64), nullable=False)
    related_resource_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), nullable=False, index=True
    )
    scheduled_for: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    timezone: Mapped[str] = mapped_column(
        String(64), nullable=False, default="UTC", server_default="UTC"
    )
    status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="PENDING", server_default="PENDING"
    )
    delivery_channel: Mapped[str] = mapped_column(
        String(20), nullable=False, default="IN_APP", server_default="IN_APP"
    )
    attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    next_retry_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_error: Mapped[str | None] = mapped_column(String(200), nullable=True)
    idempotency_key: Mapped[str] = mapped_column(String(160), nullable=False, unique=True)
    sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class Notification(Base):
    """Neutral care notification visible strictly to the authorized recipient."""

    __tablename__ = "notifications"
    __table_args__ = (
        Index(
            "ix_notifications_recipient_read_created",
            "recipient_user_id",
            "read_at",
            "created_at",
        ),
        Index("ix_notifications_elder_created", "elder_id", "created_at"),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    recipient_user_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    elder_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("elder_profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    notification_type: Mapped[str] = mapped_column(String(64), nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    related_resource_type: Mapped[str | None] = mapped_column(String(64), nullable=True)
    related_resource_id: Mapped[UUID | None] = mapped_column(Uuid(as_uuid=True), nullable=True)
    read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now, server_default=func.now()
    )


class NotificationPreference(TimestampMixin, Base):
    """User-level reminder and notification channel preferences."""

    __tablename__ = "notification_preferences"
    __table_args__ = (
        CheckConstraint(
            "preferred_channel IN ('IN_APP', 'EMAIL')",
            name="preferred_channel_valid",
        ),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    user_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("profiles.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )
    medication_reminders: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default="true"
    )
    appointment_reminders: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default="true"
    )
    task_reminders: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default="true"
    )
    document_expiry_alerts: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default="true"
    )
    application_updates: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default="true"
    )
    scheme_updates: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default="true"
    )
    quiet_hours_start: Mapped[str | None] = mapped_column(String(5), nullable=True)
    quiet_hours_end: Mapped[str | None] = mapped_column(String(5), nullable=True)
    preferred_channel: Mapped[str] = mapped_column(
        String(20), nullable=False, default="IN_APP", server_default="IN_APP"
    )
