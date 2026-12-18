"""Phase 2 elderly care management, schedules, logs, appointments, follow-ups, tasks, reminders, and notifications.

Revision ID: 20261216_0002
Revises: 20261215_0001
Create Date: 2026-12-16 22:32:00+00:00
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "20261216_0002"
down_revision: str | None = "20261215_0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Create Phase 2 care-management tables, constraints, and indexes."""
    json_type = sa.JSON().with_variant(postgresql.JSONB(astext_type=sa.Text()), "postgresql")
    now_default = sa.text("CURRENT_TIMESTAMP")

    op.create_table(
        "medications",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("elder_id", sa.Uuid(), nullable=False),
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("dosage", sa.String(length=120), nullable=False),
        sa.Column("dosage_unit", sa.String(length=64), nullable=True),
        sa.Column("instructions", sa.Text(), nullable=True),
        sa.Column("prescribed_by", sa.String(length=200), nullable=True),
        sa.Column("start_date", sa.Date(), nullable=False),
        sa.Column("end_date", sa.Date(), nullable=True),
        sa.Column("status", sa.String(length=20), server_default="ACTIVE", nullable=False),
        sa.Column("created_by_user_id", sa.Uuid(), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=now_default, nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=now_default, nullable=False
        ),
        sa.CheckConstraint(
            "status IN ('ACTIVE', 'PAUSED', 'COMPLETED', 'DISCONTINUED')",
            name=op.f("ck_medications_status_valid"),
        ),
        sa.CheckConstraint(
            "end_date IS NULL OR end_date >= start_date",
            name=op.f("ck_medications_date_range_valid"),
        ),
        sa.ForeignKeyConstraint(
            ["created_by_user_id"],
            ["profiles.id"],
            name=op.f("fk_medications_created_by_user_id_profiles"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["elder_id"],
            ["elder_profiles.id"],
            name=op.f("fk_medications_elder_id_elder_profiles"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_medications")),
    )
    op.create_index(
        op.f("ix_medications_created_by_user_id"), "medications", ["created_by_user_id"]
    )
    op.create_index(op.f("ix_medications_elder_id"), "medications", ["elder_id"])
    op.create_index("ix_medications_elder_status", "medications", ["elder_id", "status"])

    op.create_table(
        "medication_schedules",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("medication_id", sa.Uuid(), nullable=False),
        sa.Column("elder_id", sa.Uuid(), nullable=False),
        sa.Column("schedule_type", sa.String(length=32), nullable=False),
        sa.Column("scheduled_time", sa.Time(), nullable=False),
        sa.Column("recurrence_config", json_type, nullable=False),
        sa.Column("timezone", sa.String(length=64), server_default="UTC", nullable=False),
        sa.Column("start_date", sa.Date(), nullable=False),
        sa.Column("end_date", sa.Date(), nullable=True),
        sa.Column("is_active", sa.Boolean(), server_default="true", nullable=False),
        sa.Column("created_by_user_id", sa.Uuid(), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=now_default, nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=now_default, nullable=False
        ),
        sa.CheckConstraint(
            "schedule_type IN ('DAILY', 'MULTIPLE_DAILY', 'WEEKDAYS', 'CUSTOM')",
            name=op.f("ck_medication_schedules_schedule_type_valid"),
        ),
        sa.CheckConstraint(
            "end_date IS NULL OR end_date >= start_date",
            name=op.f("ck_medication_schedules_date_range_valid"),
        ),
        sa.ForeignKeyConstraint(
            ["created_by_user_id"],
            ["profiles.id"],
            name=op.f("fk_medication_schedules_created_by_user_id_profiles"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["elder_id"],
            ["elder_profiles.id"],
            name=op.f("fk_medication_schedules_elder_id_elder_profiles"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["medication_id"],
            ["medications.id"],
            name=op.f("fk_medication_schedules_medication_id_medications"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_medication_schedules")),
    )
    op.create_index(
        "ix_med_schedules_elder_active", "medication_schedules", ["elder_id", "is_active"]
    )
    op.create_index(
        "ix_med_schedules_med_active", "medication_schedules", ["medication_id", "is_active"]
    )
    op.create_index(op.f("ix_medication_schedules_elder_id"), "medication_schedules", ["elder_id"])
    op.create_index(
        op.f("ix_medication_schedules_medication_id"), "medication_schedules", ["medication_id"]
    )

    op.create_table(
        "medication_logs",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("elder_id", sa.Uuid(), nullable=False),
        sa.Column("medication_id", sa.Uuid(), nullable=False),
        sa.Column("schedule_id", sa.Uuid(), nullable=True),
        sa.Column("scheduled_for", sa.DateTime(timezone=True), nullable=False),
        sa.Column(
            "recorded_at", sa.DateTime(timezone=True), server_default=now_default, nullable=False
        ),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("recorded_by_user_id", sa.Uuid(), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=now_default, nullable=False
        ),
        sa.CheckConstraint(
            "status IN ('TAKEN', 'SKIPPED', 'MISSED')",
            name=op.f("ck_medication_logs_status_valid"),
        ),
        sa.ForeignKeyConstraint(
            ["elder_id"],
            ["elder_profiles.id"],
            name=op.f("fk_medication_logs_elder_id_elder_profiles"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["medication_id"],
            ["medications.id"],
            name=op.f("fk_medication_logs_medication_id_medications"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["recorded_by_user_id"],
            ["profiles.id"],
            name=op.f("fk_medication_logs_recorded_by_user_id_profiles"),
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["schedule_id"],
            ["medication_schedules.id"],
            name=op.f("fk_medication_logs_schedule_id_medication_schedules"),
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_medication_logs")),
        sa.UniqueConstraint("schedule_id", "scheduled_for", name="uq_med_log_schedule_occurrence"),
    )
    op.create_index("ix_med_logs_elder_scheduled", "medication_logs", ["elder_id", "scheduled_for"])
    op.create_index(
        "ix_med_logs_med_scheduled", "medication_logs", ["medication_id", "scheduled_for"]
    )
    op.create_index(op.f("ix_medication_logs_elder_id"), "medication_logs", ["elder_id"])
    op.create_index(op.f("ix_medication_logs_medication_id"), "medication_logs", ["medication_id"])
    op.create_index(
        op.f("ix_medication_logs_recorded_by_user_id"),
        "medication_logs",
        ["recorded_by_user_id"],
    )
    op.create_index(op.f("ix_medication_logs_schedule_id"), "medication_logs", ["schedule_id"])

    op.create_table(
        "appointments",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("elder_id", sa.Uuid(), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("doctor_name", sa.String(length=200), nullable=True),
        sa.Column("hospital_or_clinic", sa.String(length=200), nullable=True),
        sa.Column("appointment_type", sa.String(length=64), nullable=False),
        sa.Column("scheduled_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("timezone", sa.String(length=64), server_default="UTC", nullable=False),
        sa.Column("location", sa.String(length=300), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("status", sa.String(length=20), server_default="SCHEDULED", nullable=False),
        sa.Column("created_by_user_id", sa.Uuid(), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=now_default, nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=now_default, nullable=False
        ),
        sa.CheckConstraint(
            "status IN ('SCHEDULED', 'COMPLETED', 'CANCELLED', 'RESCHEDULED')",
            name=op.f("ck_appointments_status_valid"),
        ),
        sa.ForeignKeyConstraint(
            ["created_by_user_id"],
            ["profiles.id"],
            name=op.f("fk_appointments_created_by_user_id_profiles"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["elder_id"],
            ["elder_profiles.id"],
            name=op.f("fk_appointments_elder_id_elder_profiles"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_appointments")),
    )
    op.create_index(
        op.f("ix_appointments_created_by_user_id"), "appointments", ["created_by_user_id"]
    )
    op.create_index(op.f("ix_appointments_elder_id"), "appointments", ["elder_id"])
    op.create_index(
        "ix_appointments_elder_scheduled_status",
        "appointments",
        ["elder_id", "scheduled_at", "status"],
    )

    op.create_table(
        "health_followups",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("elder_id", sa.Uuid(), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("due_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("timezone", sa.String(length=64), server_default="UTC", nullable=False),
        sa.Column("status", sa.String(length=20), server_default="PENDING", nullable=False),
        sa.Column("related_appointment_id", sa.Uuid(), nullable=True),
        sa.Column("created_by_user_id", sa.Uuid(), nullable=False),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=now_default, nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=now_default, nullable=False
        ),
        sa.CheckConstraint(
            "status IN ('PENDING', 'COMPLETED', 'CANCELLED')",
            name=op.f("ck_health_followups_status_valid"),
        ),
        sa.ForeignKeyConstraint(
            ["created_by_user_id"],
            ["profiles.id"],
            name=op.f("fk_health_followups_created_by_user_id_profiles"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["elder_id"],
            ["elder_profiles.id"],
            name=op.f("fk_health_followups_elder_id_elder_profiles"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["related_appointment_id"],
            ["appointments.id"],
            name=op.f("fk_health_followups_related_appointment_id_appointments"),
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_health_followups")),
    )
    op.create_index(
        op.f("ix_health_followups_created_by_user_id"),
        "health_followups",
        ["created_by_user_id"],
    )
    op.create_index(
        "ix_health_followups_elder_due_status", "health_followups", ["elder_id", "due_at", "status"]
    )
    op.create_index(op.f("ix_health_followups_elder_id"), "health_followups", ["elder_id"])
    op.create_index(
        op.f("ix_health_followups_related_appointment_id"),
        "health_followups",
        ["related_appointment_id"],
    )

    op.create_table(
        "care_tasks",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("elder_id", sa.Uuid(), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("category", sa.String(length=64), nullable=False),
        sa.Column("due_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("timezone", sa.String(length=64), server_default="UTC", nullable=False),
        sa.Column("assigned_to_user_id", sa.Uuid(), nullable=True),
        sa.Column("priority", sa.String(length=20), server_default="NORMAL", nullable=False),
        sa.Column("status", sa.String(length=20), server_default="PENDING", nullable=False),
        sa.Column("created_by_user_id", sa.Uuid(), nullable=False),
        sa.Column("completed_by_user_id", sa.Uuid(), nullable=True),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=now_default, nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=now_default, nullable=False
        ),
        sa.CheckConstraint(
            "priority IN ('LOW', 'NORMAL', 'HIGH')",
            name=op.f("ck_care_tasks_priority_valid"),
        ),
        sa.CheckConstraint(
            "status IN ('PENDING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED')",
            name=op.f("ck_care_tasks_status_valid"),
        ),
        sa.ForeignKeyConstraint(
            ["assigned_to_user_id"],
            ["profiles.id"],
            name=op.f("fk_care_tasks_assigned_to_user_id_profiles"),
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["completed_by_user_id"],
            ["profiles.id"],
            name=op.f("fk_care_tasks_completed_by_user_id_profiles"),
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["created_by_user_id"],
            ["profiles.id"],
            name=op.f("fk_care_tasks_created_by_user_id_profiles"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["elder_id"],
            ["elder_profiles.id"],
            name=op.f("fk_care_tasks_elder_id_elder_profiles"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_care_tasks")),
    )
    op.create_index(
        "ix_care_tasks_assignee_status", "care_tasks", ["assigned_to_user_id", "status"]
    )
    op.create_index(
        op.f("ix_care_tasks_assigned_to_user_id"), "care_tasks", ["assigned_to_user_id"]
    )
    op.create_index(op.f("ix_care_tasks_elder_id"), "care_tasks", ["elder_id"])
    op.create_index(
        "ix_care_tasks_elder_status_due", "care_tasks", ["elder_id", "status", "due_at"]
    )

    op.create_table(
        "reminders",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("elder_id", sa.Uuid(), nullable=False),
        sa.Column("reminder_type", sa.String(length=32), nullable=False),
        sa.Column("related_resource_type", sa.String(length=64), nullable=False),
        sa.Column("related_resource_id", sa.Uuid(), nullable=False),
        sa.Column("scheduled_for", sa.DateTime(timezone=True), nullable=False),
        sa.Column("timezone", sa.String(length=64), server_default="UTC", nullable=False),
        sa.Column("status", sa.String(length=20), server_default="PENDING", nullable=False),
        sa.Column(
            "delivery_channel", sa.String(length=20), server_default="IN_APP", nullable=False
        ),
        sa.Column("attempts", sa.Integer(), server_default="0", nullable=False),
        sa.Column("next_retry_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_error", sa.String(length=200), nullable=True),
        sa.Column("idempotency_key", sa.String(length=160), nullable=False),
        sa.Column("sent_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=now_default, nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=now_default, nullable=False
        ),
        sa.CheckConstraint(
            "reminder_type IN ('MEDICATION', 'APPOINTMENT', 'FOLLOWUP', 'CARE_TASK', 'MISSED_DOSE')",
            name=op.f("ck_reminders_reminder_type_valid"),
        ),
        sa.CheckConstraint(
            "status IN ('PENDING', 'SENT', 'FAILED', 'CANCELLED')",
            name=op.f("ck_reminders_status_valid"),
        ),
        sa.CheckConstraint(
            "delivery_channel IN ('IN_APP', 'EMAIL')",
            name=op.f("ck_reminders_delivery_channel_valid"),
        ),
        sa.CheckConstraint("attempts >= 0", name=op.f("ck_reminders_attempts_non_negative")),
        sa.ForeignKeyConstraint(
            ["elder_id"],
            ["elder_profiles.id"],
            name=op.f("fk_reminders_elder_id_elder_profiles"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_reminders")),
        sa.UniqueConstraint("idempotency_key", name=op.f("uq_reminders_idempotency_key")),
    )
    op.create_index(op.f("ix_reminders_elder_id"), "reminders", ["elder_id"])
    op.create_index(
        "ix_reminders_elder_scheduled_status",
        "reminders",
        ["elder_id", "scheduled_for", "status"],
    )
    op.create_index(op.f("ix_reminders_related_resource_id"), "reminders", ["related_resource_id"])
    op.create_index(
        "ix_reminders_status_retry", "reminders", ["status", "scheduled_for", "next_retry_at"]
    )

    op.create_table(
        "notifications",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("recipient_user_id", sa.Uuid(), nullable=False),
        sa.Column("elder_id", sa.Uuid(), nullable=False),
        sa.Column("notification_type", sa.String(length=64), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column("related_resource_type", sa.String(length=64), nullable=True),
        sa.Column("related_resource_id", sa.Uuid(), nullable=True),
        sa.Column("read_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=now_default, nullable=False
        ),
        sa.ForeignKeyConstraint(
            ["elder_id"],
            ["elder_profiles.id"],
            name=op.f("fk_notifications_elder_id_elder_profiles"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["recipient_user_id"],
            ["profiles.id"],
            name=op.f("fk_notifications_recipient_user_id_profiles"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_notifications")),
    )
    op.create_index("ix_notifications_elder_created", "notifications", ["elder_id", "created_at"])
    op.create_index(op.f("ix_notifications_elder_id"), "notifications", ["elder_id"])
    op.create_index(
        op.f("ix_notifications_recipient_user_id"), "notifications", ["recipient_user_id"]
    )
    op.create_index(
        "ix_notifications_recipient_read_created",
        "notifications",
        ["recipient_user_id", "read_at", "created_at"],
    )


def downgrade() -> None:
    """Drop Phase 2 care-management tables."""
    op.drop_table("notifications")
    op.drop_table("reminders")
    op.drop_table("care_tasks")
    op.drop_table("health_followups")
    op.drop_table("appointments")
    op.drop_table("medication_logs")
    op.drop_table("medication_schedules")
    op.drop_table("medications")
