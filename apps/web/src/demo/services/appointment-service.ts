import type { Appointment, HealthFollowup } from "@careos-saathi/shared-types";
import { demoNowIso, nextDemoId } from "@/demo/data/seed-helpers";
import {
  appendDemoAudit,
  DemoHttpError,
  requireDemoUser,
  requireElderAccess,
} from "@/demo/services/access";
import { loadDemoDatabase, updateDemoDatabase } from "@/demo/storage/demo-storage";

export const demoAppointmentService = {
  listAppointments(elderId: string): Appointment[] {
    const db = loadDemoDatabase();
    const user = requireDemoUser(db);
    requireElderAccess(db, user, elderId, "VIEW_CARE");
    return db.appointments
      .filter((a) => a.elderId === elderId)
      .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
  },

  createAppointment(
    elderId: string,
    payload: {
      title: string;
      doctorName?: string | null;
      hospitalOrClinic?: string | null;
      appointmentType: string;
      scheduledAt: string;
      timezone?: string;
      location?: string | null;
      notes?: string | null;
    }
  ): Appointment {
    if (!payload.title?.trim()) {
      throw new DemoHttpError(422, "VALIDATION_ERROR", "Appointment title is required.");
    }
    return updateDemoDatabase((db) => {
      const user = requireDemoUser(db);
      requireElderAccess(db, user, elderId, "MANAGE_CARE");
      const now = demoNowIso();
      const appt: Appointment = {
        id: nextDemoId("appt"),
        elderId,
        title: payload.title.trim(),
        doctorName: payload.doctorName ?? null,
        hospitalOrClinic: payload.hospitalOrClinic ?? null,
        appointmentType: payload.appointmentType || "CHECKUP",
        scheduledAt: payload.scheduledAt,
        timezone: payload.timezone ?? "Asia/Kolkata",
        location: payload.location ?? null,
        notes: payload.notes ?? null,
        status: "SCHEDULED",
        createdByUserId: user.id,
        createdAt: now,
        updatedAt: now,
      };
      db.appointments.push(appt);
      appendDemoAudit(
        db,
        user,
        "APPOINTMENT_CREATED",
        "appointment",
        appt.id,
        `Scheduled appointment ${appt.title}`
      );
      return appt;
    });
  },

  updateAppointment(
    elderId: string,
    appointmentId: string,
    payload: Partial<
      Omit<Appointment, "id" | "elderId" | "createdByUserId" | "createdAt" | "updatedAt">
    >
  ): Appointment {
    return updateDemoDatabase((db) => {
      const user = requireDemoUser(db);
      requireElderAccess(db, user, elderId, "MANAGE_CARE");
      const appt = db.appointments.find((a) => a.id === appointmentId && a.elderId === elderId);
      if (!appt) throw new DemoHttpError(404, "NOT_FOUND", "Appointment not found.");
      Object.assign(appt, payload, { updatedAt: demoNowIso() });
      appendDemoAudit(
        db,
        user,
        "APPOINTMENT_UPDATED",
        "appointment",
        appt.id,
        `Updated appointment ${appt.title}`
      );
      return appt;
    });
  },

  listFollowups(elderId: string): HealthFollowup[] {
    const db = loadDemoDatabase();
    const user = requireDemoUser(db);
    requireElderAccess(db, user, elderId, "VIEW_CARE");
    return db.followups
      .filter((f) => f.elderId === elderId)
      .sort((a, b) => a.dueAt.localeCompare(b.dueAt));
  },

  createFollowup(
    elderId: string,
    payload: {
      title: string;
      description: string;
      dueAt: string;
      timezone?: string;
      relatedAppointmentId?: string | null;
    }
  ): HealthFollowup {
    if (!payload.title?.trim() || !payload.description?.trim()) {
      throw new DemoHttpError(
        422,
        "VALIDATION_ERROR",
        "Follow-up title and description are required."
      );
    }
    return updateDemoDatabase((db) => {
      const user = requireDemoUser(db);
      requireElderAccess(db, user, elderId, "MANAGE_CARE");
      const now = demoNowIso();
      const followup: HealthFollowup = {
        id: nextDemoId("fu"),
        elderId,
        title: payload.title.trim(),
        description: payload.description.trim(),
        dueAt: payload.dueAt,
        timezone: payload.timezone ?? "Asia/Kolkata",
        status: "PENDING",
        relatedAppointmentId: payload.relatedAppointmentId ?? null,
        createdByUserId: user.id,
        completedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      db.followups.push(followup);
      appendDemoAudit(
        db,
        user,
        "FOLLOWUP_CREATED",
        "health_followup",
        followup.id,
        `Created follow-up ${followup.title}`
      );
      return followup;
    });
  },

  setFollowupStatus(
    elderId: string,
    followupId: string,
    status: "COMPLETED" | "CANCELLED"
  ): HealthFollowup {
    return updateDemoDatabase((db) => {
      const user = requireDemoUser(db);
      requireElderAccess(db, user, elderId, "MANAGE_CARE");
      const fu = db.followups.find((f) => f.id === followupId && f.elderId === elderId);
      if (!fu) throw new DemoHttpError(404, "NOT_FOUND", "Follow-up not found.");
      const now = demoNowIso();
      fu.status = status;
      fu.completedAt = status === "COMPLETED" ? now : null;
      fu.updatedAt = now;
      return fu;
    });
  },
};
