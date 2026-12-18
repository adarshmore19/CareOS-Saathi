"""Repository data access layer for Phase 2 elderly care management."""

from datetime import datetime
from typing import Any
from uuid import UUID

from sqlalchemy import func, or_, select
from sqlalchemy.orm import selectinload

from app.models.care import (
    Appointment,
    CareTask,
    HealthFollowup,
    Medication,
    MedicationLog,
    MedicationSchedule,
    Notification,
    NotificationPreference,
    Reminder,
)
from app.repositories.base import BaseRepository


class CareRepository(BaseRepository):
    """Typed elder-scoped persistence operations for medications, tasks, and alerts."""

    # --- Medications ---

    async def list_medications(
        self,
        elder_id: UUID,
        *,
        status: str | None = None,
        limit: int = 50,
        offset: int = 0,
    ) -> tuple[list[Medication], int]:
        filters = [Medication.elder_id == elder_id]
        if status is not None:
            filters.append(Medication.status == status)
        total = int(
            await self.session.scalar(select(func.count()).select_from(Medication).where(*filters))
            or 0
        )
        stmt = (
            select(Medication)
            .where(*filters)
            .order_by(Medication.created_at.desc())
            .limit(limit)
            .offset(offset)
        )
        return list(await self.session.scalars(stmt)), total

    async def get_medication(self, elder_id: UUID, medication_id: UUID) -> Medication | None:
        return await self.session.scalar(
            select(Medication).where(
                Medication.id == medication_id, Medication.elder_id == elder_id
            )
        )

    async def create_medication(self, **kwargs: Any) -> Medication:
        med = Medication(**kwargs)
        self.session.add(med)
        await self.session.flush()
        await self.session.refresh(med)
        return med

    # --- Medication Schedules ---

    async def list_schedules(
        self,
        elder_id: UUID,
        *,
        medication_id: UUID | None = None,
        active_only: bool = False,
        limit: int = 100,
        offset: int = 0,
    ) -> tuple[list[MedicationSchedule], int]:
        filters = [MedicationSchedule.elder_id == elder_id]
        if medication_id is not None:
            filters.append(MedicationSchedule.medication_id == medication_id)
        if active_only:
            filters.append(MedicationSchedule.is_active.is_(True))
        total = int(
            await self.session.scalar(
                select(func.count()).select_from(MedicationSchedule).where(*filters)
            )
            or 0
        )
        stmt = (
            select(MedicationSchedule)
            .where(*filters)
            .order_by(MedicationSchedule.scheduled_time.asc())
            .limit(limit)
            .offset(offset)
        )
        return list(await self.session.scalars(stmt)), total

    async def list_active_schedules_with_medication(
        self, elder_id: UUID
    ) -> list[MedicationSchedule]:
        stmt = (
            select(MedicationSchedule)
            .join(Medication, MedicationSchedule.medication_id == Medication.id)
            .options(selectinload(MedicationSchedule.medication))
            .where(
                MedicationSchedule.elder_id == elder_id,
                MedicationSchedule.is_active.is_(True),
                Medication.status == "ACTIVE",
            )
            .order_by(MedicationSchedule.scheduled_time.asc())
        )
        return list(await self.session.scalars(stmt))

    async def get_schedule(self, elder_id: UUID, schedule_id: UUID) -> MedicationSchedule | None:
        return await self.session.scalar(
            select(MedicationSchedule).where(
                MedicationSchedule.id == schedule_id,
                MedicationSchedule.elder_id == elder_id,
            )
        )

    async def create_schedule(self, **kwargs: Any) -> MedicationSchedule:
        schedule = MedicationSchedule(**kwargs)
        self.session.add(schedule)
        await self.session.flush()
        await self.session.refresh(schedule)
        return schedule

    # --- Medication Logs ---

    async def list_medication_logs(
        self,
        elder_id: UUID,
        *,
        medication_id: UUID | None = None,
        status: str | None = None,
        limit: int = 50,
        offset: int = 0,
    ) -> tuple[list[MedicationLog], int]:
        filters = [MedicationLog.elder_id == elder_id]
        if medication_id is not None:
            filters.append(MedicationLog.medication_id == medication_id)
        if status is not None:
            filters.append(MedicationLog.status == status)
        total = int(
            await self.session.scalar(
                select(func.count()).select_from(MedicationLog).where(*filters)
            )
            or 0
        )
        stmt = (
            select(MedicationLog)
            .where(*filters)
            .order_by(MedicationLog.scheduled_for.desc(), MedicationLog.created_at.desc())
            .limit(limit)
            .offset(offset)
        )
        return list(await self.session.scalars(stmt)), total

    async def get_medication_log(self, elder_id: UUID, log_id: UUID) -> MedicationLog | None:
        return await self.session.scalar(
            select(MedicationLog).where(
                MedicationLog.id == log_id, MedicationLog.elder_id == elder_id
            )
        )

    async def get_log_by_schedule_occurrence(
        self, schedule_id: UUID, scheduled_for: datetime
    ) -> MedicationLog | None:
        return await self.session.scalar(
            select(MedicationLog).where(
                MedicationLog.schedule_id == schedule_id,
                MedicationLog.scheduled_for == scheduled_for,
            )
        )

    async def get_logs_in_window(
        self, elder_id: UUID, window_start: datetime, window_end: datetime
    ) -> list[MedicationLog]:
        stmt = select(MedicationLog).where(
            MedicationLog.elder_id == elder_id,
            MedicationLog.scheduled_for >= window_start,
            MedicationLog.scheduled_for <= window_end,
        )
        return list(await self.session.scalars(stmt))

    async def create_medication_log(self, **kwargs: Any) -> MedicationLog:
        entry = MedicationLog(**kwargs)
        self.session.add(entry)
        await self.session.flush()
        await self.session.refresh(entry)
        return entry

    # --- Appointments ---

    async def list_appointments(
        self,
        elder_id: UUID,
        *,
        status: str | None = None,
        limit: int = 50,
        offset: int = 0,
    ) -> tuple[list[Appointment], int]:
        filters = [Appointment.elder_id == elder_id]
        if status is not None:
            filters.append(Appointment.status == status)
        total = int(
            await self.session.scalar(select(func.count()).select_from(Appointment).where(*filters))
            or 0
        )
        stmt = (
            select(Appointment)
            .where(*filters)
            .order_by(Appointment.scheduled_at.asc())
            .limit(limit)
            .offset(offset)
        )
        return list(await self.session.scalars(stmt)), total

    async def get_appointment(self, elder_id: UUID, appointment_id: UUID) -> Appointment | None:
        return await self.session.scalar(
            select(Appointment).where(
                Appointment.id == appointment_id, Appointment.elder_id == elder_id
            )
        )

    async def create_appointment(self, **kwargs: Any) -> Appointment:
        appt = Appointment(**kwargs)
        self.session.add(appt)
        await self.session.flush()
        await self.session.refresh(appt)
        return appt

    # --- Health Follow-ups ---

    async def list_followups(
        self,
        elder_id: UUID,
        *,
        status: str | None = None,
        limit: int = 50,
        offset: int = 0,
    ) -> tuple[list[HealthFollowup], int]:
        filters = [HealthFollowup.elder_id == elder_id]
        if status is not None:
            filters.append(HealthFollowup.status == status)
        total = int(
            await self.session.scalar(
                select(func.count()).select_from(HealthFollowup).where(*filters)
            )
            or 0
        )
        stmt = (
            select(HealthFollowup)
            .where(*filters)
            .order_by(HealthFollowup.due_at.asc())
            .limit(limit)
            .offset(offset)
        )
        return list(await self.session.scalars(stmt)), total

    async def get_followup(self, elder_id: UUID, followup_id: UUID) -> HealthFollowup | None:
        return await self.session.scalar(
            select(HealthFollowup).where(
                HealthFollowup.id == followup_id, HealthFollowup.elder_id == elder_id
            )
        )

    async def create_followup(self, **kwargs: Any) -> HealthFollowup:
        followup = HealthFollowup(**kwargs)
        self.session.add(followup)
        await self.session.flush()
        await self.session.refresh(followup)
        return followup

    # --- Care Tasks ---

    async def list_care_tasks(
        self,
        elder_id: UUID,
        *,
        status: str | None = None,
        assigned_to_user_id: UUID | None = None,
        limit: int = 50,
        offset: int = 0,
    ) -> tuple[list[CareTask], int]:
        filters = [CareTask.elder_id == elder_id]
        if status is not None:
            filters.append(CareTask.status == status)
        if assigned_to_user_id is not None:
            filters.append(CareTask.assigned_to_user_id == assigned_to_user_id)
        total = int(
            await self.session.scalar(select(func.count()).select_from(CareTask).where(*filters))
            or 0
        )
        stmt = (
            select(CareTask)
            .where(*filters)
            .order_by(CareTask.due_at.asc().nulls_last(), CareTask.created_at.desc())
            .limit(limit)
            .offset(offset)
        )
        return list(await self.session.scalars(stmt)), total

    async def get_care_task(self, elder_id: UUID, task_id: UUID) -> CareTask | None:
        return await self.session.scalar(
            select(CareTask).where(CareTask.id == task_id, CareTask.elder_id == elder_id)
        )

    async def create_care_task(self, **kwargs: Any) -> CareTask:
        task = CareTask(**kwargs)
        self.session.add(task)
        await self.session.flush()
        await self.session.refresh(task)
        return task

    # --- Reminders & Notifications ---

    async def list_reminders(
        self,
        elder_id: UUID,
        *,
        status: str | None = None,
        limit: int = 50,
        offset: int = 0,
    ) -> tuple[list[Reminder], int]:
        filters = [Reminder.elder_id == elder_id]
        if status is not None:
            filters.append(Reminder.status == status)
        total = int(
            await self.session.scalar(select(func.count()).select_from(Reminder).where(*filters))
            or 0
        )
        stmt = (
            select(Reminder)
            .where(*filters)
            .order_by(Reminder.scheduled_for.asc())
            .limit(limit)
            .offset(offset)
        )
        return list(await self.session.scalars(stmt)), total

    async def get_reminder_by_idempotency_key(self, idempotency_key: str) -> Reminder | None:
        return await self.session.scalar(
            select(Reminder).where(Reminder.idempotency_key == idempotency_key)
        )

    async def create_reminder(self, **kwargs: Any) -> Reminder:
        reminder = Reminder(**kwargs)
        self.session.add(reminder)
        await self.session.flush()
        await self.session.refresh(reminder)
        return reminder

    async def list_pending_reminders_for_resource(
        self, elder_id: UUID, resource_type: str, resource_id: UUID
    ) -> list[Reminder]:
        stmt = select(Reminder).where(
            Reminder.elder_id == elder_id,
            Reminder.related_resource_type == resource_type,
            Reminder.related_resource_id == resource_id,
            Reminder.status == "PENDING",
        )
        return list(await self.session.scalars(stmt))

    async def list_due_reminders(self, elder_id: UUID, now: datetime) -> list[Reminder]:
        stmt = (
            select(Reminder)
            .where(
                Reminder.elder_id == elder_id,
                Reminder.status == "PENDING",
                Reminder.scheduled_for <= now,
                or_(Reminder.next_retry_at.is_(None), Reminder.next_retry_at <= now),
            )
            .order_by(Reminder.scheduled_for.asc())
        )
        return list(await self.session.scalars(stmt))

    async def list_notifications_for_user(
        self,
        recipient_user_id: UUID,
        *,
        unread_only: bool = False,
        limit: int = 50,
        offset: int = 0,
    ) -> tuple[list[Notification], int]:
        filters = [Notification.recipient_user_id == recipient_user_id]
        if unread_only:
            filters.append(Notification.read_at.is_(None))
        total = int(
            await self.session.scalar(
                select(func.count()).select_from(Notification).where(*filters)
            )
            or 0
        )
        stmt = (
            select(Notification)
            .where(*filters)
            .order_by(Notification.created_at.desc())
            .limit(limit)
            .offset(offset)
        )
        return list(await self.session.scalars(stmt)), total

    async def count_unread_notifications(self, recipient_user_id: UUID) -> int:
        return int(
            await self.session.scalar(
                select(func.count())
                .select_from(Notification)
                .where(
                    Notification.recipient_user_id == recipient_user_id,
                    Notification.read_at.is_(None),
                )
            )
            or 0
        )

    async def get_notification_for_user(
        self, recipient_user_id: UUID, notification_id: UUID
    ) -> Notification | None:
        return await self.session.scalar(
            select(Notification).where(
                Notification.id == notification_id,
                Notification.recipient_user_id == recipient_user_id,
            )
        )

    async def create_notification(self, **kwargs: Any) -> Notification:
        notification = Notification(**kwargs)
        self.session.add(notification)
        await self.session.flush()
        await self.session.refresh(notification)
        return notification

    async def get_notification_preference(self, user_id: UUID) -> NotificationPreference | None:
        return await self.session.scalar(
            select(NotificationPreference).where(NotificationPreference.user_id == user_id)
        )

    async def get_or_create_notification_preference(self, user_id: UUID) -> NotificationPreference:
        pref = await self.get_notification_preference(user_id)
        if pref is not None:
            return pref
        pref = NotificationPreference(user_id=user_id)
        self.session.add(pref)
        await self.session.flush()
        await self.session.refresh(pref)
        return pref
