import type {
  Medication,
  MedicationLog,
  MedicationSchedule,
  MedicationStatus,
  RecurrenceConfig,
  ScheduledOccurrence,
  ScheduleType,
  UserMedicationLogStatus,
} from "@careos-saathi/shared-types";
import { demoNowIso, nextDemoId } from "@/demo/data/seed-helpers";
import {
  appendDemoAudit,
  DemoHttpError,
  requireDemoUser,
  requireElderAccess,
} from "@/demo/services/access";
import { loadDemoDatabase, updateDemoDatabase } from "@/demo/storage/demo-storage";
import type { DemoDatabaseState } from "@/demo/types/demo-types";

export function buildTodayOccurrences(
  db: DemoDatabaseState,
  elderId: string
): ScheduledOccurrence[] {
  const todayIso = new Date().toISOString().slice(0, 10);
  const activeMeds = db.medications.filter((m) => m.elderId === elderId && m.status === "ACTIVE");
  const activeMedMap = new Map(activeMeds.map((m) => [m.id, m]));
  const logsToday = db.medicationLogs.filter(
    (l) => l.elderId === elderId && l.scheduledFor.slice(0, 10) === todayIso
  );

  const occurrences: ScheduledOccurrence[] = [];
  for (const sched of db.medicationSchedules) {
    if (sched.elderId !== elderId || !sched.isActive) continue;
    const med = activeMedMap.get(sched.medicationId);
    if (!med) continue;

    const times: string[] =
      sched.scheduleType === "MULTIPLE_DAILY" && sched.recurrenceConfig.times.length > 0
        ? sched.recurrenceConfig.times
        : [sched.scheduledTime.slice(0, 5)];

    for (const time of times) {
      const normalizedTime = time.slice(0, 5).padStart(5, "0");
      const scheduledFor = `${todayIso}T${normalizedTime}:00+05:30`;
      const existingLog =
        logsToday.find(
          (l) =>
            l.medicationId === med.id &&
            (l.scheduleId === sched.id || l.scheduledFor === scheduledFor)
        ) ?? null;

      occurrences.push({
        scheduleId: sched.id,
        medicationId: med.id,
        medicationName: med.name,
        dosage: med.dosage,
        dosageUnit: med.dosageUnit,
        timezone: sched.timezone,
        scheduledFor,
        log: existingLog,
      });
    }
  }
  return occurrences.sort((a, b) => a.scheduledFor.localeCompare(b.scheduledFor));
}

export const demoMedicationService = {
  listMedications(elderId: string, status?: MedicationStatus): Medication[] {
    const db = loadDemoDatabase();
    const user = requireDemoUser(db);
    requireElderAccess(db, user, elderId, "VIEW_CARE");
    return db.medications.filter((m) => m.elderId === elderId && (!status || m.status === status));
  },

  createMedication(
    elderId: string,
    payload: {
      name: string;
      description?: string | null;
      dosage: string;
      dosageUnit?: string | null;
      instructions?: string | null;
      prescribedBy?: string | null;
      startDate: string;
      endDate?: string | null;
    }
  ): Medication {
    if (!payload.name?.trim() || !payload.dosage?.trim()) {
      throw new DemoHttpError(422, "VALIDATION_ERROR", "Medication name and dosage are required.");
    }
    return updateDemoDatabase((db) => {
      const user = requireDemoUser(db);
      requireElderAccess(db, user, elderId, "MANAGE_CARE");
      const now = demoNowIso();
      const med: Medication = {
        id: nextDemoId("med"),
        elderId,
        name: payload.name.trim(),
        description: payload.description ?? null,
        dosage: payload.dosage.trim(),
        dosageUnit: payload.dosageUnit ?? null,
        instructions: payload.instructions ?? null,
        prescribedBy: payload.prescribedBy ?? null,
        startDate: payload.startDate,
        endDate: payload.endDate ?? null,
        status: "ACTIVE",
        createdByUserId: user.id,
        createdAt: now,
        updatedAt: now,
      };
      db.medications.unshift(med);
      appendDemoAudit(
        db,
        user,
        "MEDICATION_CREATED",
        "medication",
        med.id,
        `Added medication ${med.name}`
      );
      return med;
    });
  },

  updateMedication(
    elderId: string,
    medicationId: string,
    payload: Partial<{
      name: string;
      description: string | null;
      dosage: string;
      dosageUnit: string | null;
      instructions: string | null;
      prescribedBy: string | null;
      startDate: string;
      endDate: string | null;
      status: MedicationStatus;
    }>
  ): Medication {
    return updateDemoDatabase((db) => {
      const user = requireDemoUser(db);
      requireElderAccess(db, user, elderId, "MANAGE_CARE");
      const med = db.medications.find((m) => m.id === medicationId && m.elderId === elderId);
      if (!med) throw new DemoHttpError(404, "NOT_FOUND", "Medication not found.");
      Object.assign(med, payload, { updatedAt: demoNowIso() });
      appendDemoAudit(
        db,
        user,
        "MEDICATION_UPDATED",
        "medication",
        med.id,
        `Updated medication ${med.name}`
      );
      return med;
    });
  },

  deleteMedication(elderId: string, medicationId: string): { deleted: string } {
    return updateDemoDatabase((db) => {
      const user = requireDemoUser(db);
      requireElderAccess(db, user, elderId, "MANAGE_CARE");
      const idx = db.medications.findIndex((m) => m.id === medicationId && m.elderId === elderId);
      if (idx === -1) throw new DemoHttpError(404, "NOT_FOUND", "Medication not found.");
      const removed = db.medications[idx]!;
      db.medications.splice(idx, 1);
      db.medicationSchedules = db.medicationSchedules.filter(
        (s) => s.medicationId !== medicationId
      );
      db.medicationLogs = db.medicationLogs.filter((l) => l.medicationId !== medicationId);
      appendDemoAudit(
        db,
        user,
        "MEDICATION_DELETED",
        "medication",
        medicationId,
        `Deleted medication ${removed.name}`
      );
      return { deleted: medicationId };
    });
  },

  setMedicationStatus(elderId: string, medicationId: string, status: MedicationStatus): Medication {
    return this.updateMedication(elderId, medicationId, { status });
  },

  listSchedules(elderId: string): MedicationSchedule[] {
    const db = loadDemoDatabase();
    const user = requireDemoUser(db);
    requireElderAccess(db, user, elderId, "VIEW_CARE");
    return db.medicationSchedules.filter((s) => s.elderId === elderId);
  },

  createSchedule(
    elderId: string,
    payload: {
      medicationId: string;
      scheduleType: ScheduleType;
      scheduledTime: string;
      recurrenceConfig?: Partial<RecurrenceConfig>;
      timezone?: string;
      startDate: string;
      endDate?: string | null;
    }
  ): MedicationSchedule {
    return updateDemoDatabase((db) => {
      const user = requireDemoUser(db);
      requireElderAccess(db, user, elderId, "MANAGE_CARE");
      const med = db.medications.find(
        (m) => m.id === payload.medicationId && m.elderId === elderId
      );
      if (!med) {
        throw new DemoHttpError(404, "NOT_FOUND", "Medication does not belong to this elder.");
      }
      const now = demoNowIso();
      const schedule: MedicationSchedule = {
        id: nextDemoId("sched"),
        medicationId: med.id,
        elderId,
        scheduleType: payload.scheduleType,
        scheduledTime: payload.scheduledTime,
        recurrenceConfig: {
          times: payload.recurrenceConfig?.times ?? [payload.scheduledTime.slice(0, 5)],
          weekdays: payload.recurrenceConfig?.weekdays ?? [],
          intervalDays: payload.recurrenceConfig?.intervalDays ?? null,
        },
        timezone: payload.timezone ?? "Asia/Kolkata",
        startDate: payload.startDate,
        endDate: payload.endDate ?? null,
        isActive: true,
        createdByUserId: user.id,
        createdAt: now,
        updatedAt: now,
      };
      db.medicationSchedules.push(schedule);
      appendDemoAudit(
        db,
        user,
        "MED_SCHEDULE_CREATED",
        "medication_schedule",
        schedule.id,
        `Scheduled ${med.name} at ${schedule.scheduledTime}`
      );
      return schedule;
    });
  },

  deactivateSchedule(elderId: string, scheduleId: string): MedicationSchedule {
    return updateDemoDatabase((db) => {
      const user = requireDemoUser(db);
      requireElderAccess(db, user, elderId, "MANAGE_CARE");
      const sched = db.medicationSchedules.find(
        (s) => s.id === scheduleId && s.elderId === elderId
      );
      if (!sched) throw new DemoHttpError(404, "NOT_FOUND", "Medication schedule not found.");
      sched.isActive = false;
      sched.updatedAt = demoNowIso();
      return sched;
    });
  },

  listMedicationLogs(elderId: string): MedicationLog[] {
    const db = loadDemoDatabase();
    const user = requireDemoUser(db);
    requireElderAccess(db, user, elderId, "VIEW_CARE");
    return db.medicationLogs
      .filter((l) => l.elderId === elderId)
      .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));
  },

  recordMedicationLog(
    elderId: string,
    payload: {
      medicationId: string;
      scheduleId?: string | null;
      scheduledFor: string;
      status: UserMedicationLogStatus;
      notes?: string | null;
    }
  ): MedicationLog {
    return updateDemoDatabase((db) => {
      const user = requireDemoUser(db);
      requireElderAccess(db, user, elderId, "MANAGE_CARE");
      const med = db.medications.find(
        (m) => m.id === payload.medicationId && m.elderId === elderId
      );
      if (!med) {
        throw new DemoHttpError(404, "NOT_FOUND", "Medication does not belong to this elder.");
      }

      const duplicate = db.medicationLogs.find(
        (l) =>
          l.elderId === elderId &&
          l.medicationId === payload.medicationId &&
          l.scheduledFor === payload.scheduledFor &&
          (payload.scheduleId ? l.scheduleId === payload.scheduleId : true)
      );
      if (duplicate) {
        throw new DemoHttpError(
          409,
          "DUPLICATE_LOG",
          "Medication status was already recorded for this scheduled slot."
        );
      }

      const now = demoNowIso();
      const log: MedicationLog = {
        id: nextDemoId("mlog"),
        elderId,
        medicationId: med.id,
        scheduleId: payload.scheduleId ?? null,
        scheduledFor: payload.scheduledFor,
        recordedAt: now,
        status: payload.status,
        recordedByUserId: user.id,
        isAutoDetected: false,
        notes: payload.notes ?? null,
        createdAt: now,
      };
      db.medicationLogs.unshift(log);
      appendDemoAudit(
        db,
        user,
        "MED_LOG_RECORDED",
        "medication_log",
        log.id,
        `Recorded ${payload.status} for ${med.name}`
      );
      return log;
    });
  },

  updateMedicationLog(
    elderId: string,
    logId: string,
    payload: { status?: UserMedicationLogStatus; notes?: string | null }
  ): MedicationLog {
    return updateDemoDatabase((db) => {
      const user = requireDemoUser(db);
      requireElderAccess(db, user, elderId, "MANAGE_CARE");
      const log = db.medicationLogs.find((l) => l.id === logId && l.elderId === elderId);
      if (!log) throw new DemoHttpError(404, "NOT_FOUND", "Medication log not found.");
      if (payload.status) log.status = payload.status;
      if (payload.notes !== undefined) log.notes = payload.notes;
      log.recordedAt = demoNowIso();
      return log;
    });
  },
};
