import type {
  CareNotification,
  CareOverview,
  NotificationPreference,
  Reminder,
  ReminderSyncResult,
  UnreadCount,
} from "@careos-saathi/shared-types";
import { demoNowIso, nextDemoId } from "@/demo/data/seed-helpers";
import { requireDemoUser, requireElderAccess } from "@/demo/services/access";
import { buildTodayOccurrences } from "@/demo/services/medication-service";
import { loadDemoDatabase, updateDemoDatabase } from "@/demo/storage/demo-storage";

export const demoNotificationService = {
  getCareOverview(elderId: string): CareOverview {
    const db = loadDemoDatabase();
    const user = requireDemoUser(db);
    requireElderAccess(db, user, elderId, "VIEW_CARE");

    const nowIso = demoNowIso();
    const activeMedicationsCount = db.medications.filter(
      (m) => m.elderId === elderId && m.status === "ACTIVE"
    ).length;

    const todayOccurrences = buildTodayOccurrences(db, elderId);
    const missedRecordings = db.medicationLogs.filter(
      (l) => l.elderId === elderId && l.status === "MISSED"
    );
    const upcomingAppointments = db.appointments
      .filter(
        (a) =>
          a.elderId === elderId &&
          (a.status === "SCHEDULED" || a.status === "RESCHEDULED") &&
          a.scheduledAt >= nowIso
      )
      .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
    const pendingFollowups = db.followups.filter(
      (f) => f.elderId === elderId && f.status === "PENDING"
    );
    const pendingTasks = db.careTasks.filter(
      (t) => t.elderId === elderId && (t.status === "PENDING" || t.status === "IN_PROGRESS")
    );
    const upcomingReminders = db.reminders
      .filter((r) => r.elderId === elderId && r.status === "PENDING")
      .sort((a, b) => a.scheduledFor.localeCompare(b.scheduledFor));

    return {
      elderId,
      activeMedicationsCount,
      todayOccurrences,
      missedRecordings,
      upcomingAppointments,
      pendingFollowups,
      pendingTasks,
      upcomingReminders,
    };
  },

  listReminders(elderId: string): Reminder[] {
    const db = loadDemoDatabase();
    const user = requireDemoUser(db);
    requireElderAccess(db, user, elderId, "VIEW_CARE");
    return db.reminders
      .filter((r) => r.elderId === elderId)
      .sort((a, b) => a.scheduledFor.localeCompare(b.scheduledFor));
  },

  syncReminders(elderId: string): ReminderSyncResult {
    return updateDemoDatabase((db) => {
      const user = requireDemoUser(db);
      requireElderAccess(db, user, elderId, "MANAGE_CARE");
      const now = demoNowIso();
      let remindersCreated = 0;

      const appointments = db.appointments.filter(
        (a) => a.elderId === elderId && a.status === "SCHEDULED" && a.scheduledAt > now
      );
      for (const appt of appointments) {
        const exists = db.reminders.some(
          (r) => r.elderId === elderId && r.relatedResourceId === appt.id
        );
        if (!exists) {
          db.reminders.push({
            id: nextDemoId("rem"),
            elderId,
            reminderType: "APPOINTMENT",
            relatedResourceType: "APPOINTMENT",
            relatedResourceId: appt.id,
            scheduledFor: appt.scheduledAt,
            timezone: appt.timezone,
            status: "PENDING",
            deliveryChannel: "IN_APP",
            attempts: 0,
            nextRetryAt: null,
            sentAt: null,
            createdAt: now,
            updatedAt: now,
          });
          remindersCreated += 1;
        }
      }

      return {
        remindersCreated,
        remindersCancelled: 0,
        remindersDispatched: 0,
        remindersFailed: 0,
        missedLogsRecorded: 0,
      };
    });
  },

  listNotifications(unreadOnly = false): CareNotification[] {
    const db = loadDemoDatabase();
    const user = requireDemoUser(db);
    const items = db.notificationsByUser[user.id] ?? [];
    return items
      .filter((n) => (!unreadOnly ? true : n.readAt === null))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  getUnreadCount(): UnreadCount {
    const unreadCount = this.listNotifications(true).length;
    return { unreadCount };
  },

  markRead(notificationId: string): CareNotification | null {
    return updateDemoDatabase((db) => {
      const user = requireDemoUser(db);
      const list = db.notificationsByUser[user.id] ?? [];
      const item = list.find((n) => n.id === notificationId);
      if (item && item.readAt === null) {
        item.readAt = demoNowIso();
      }
      return item ?? null;
    });
  },

  markAllRead(): UnreadCount {
    return updateDemoDatabase((db) => {
      const user = requireDemoUser(db);
      const list = db.notificationsByUser[user.id] ?? [];
      const now = demoNowIso();
      for (const item of list) {
        if (item.readAt === null) item.readAt = now;
      }
      return { unreadCount: 0 };
    });
  },

  getPreferences(): NotificationPreference {
    const db = loadDemoDatabase();
    const user = requireDemoUser(db);
    return (
      db.notificationPreferencesByUser[user.id] ?? {
        userId: user.id,
        medicationReminders: true,
        appointmentReminders: true,
        taskReminders: true,
        documentExpiryAlerts: true,
        applicationUpdates: true,
        schemeUpdates: true,
        quietHoursStart: "22:00",
        quietHoursEnd: "07:00",
        preferredChannel: "IN_APP",
        updatedAt: demoNowIso(),
      }
    );
  },

  updatePreferences(
    payload: Partial<Omit<NotificationPreference, "userId" | "updatedAt">>
  ): NotificationPreference {
    return updateDemoDatabase((db) => {
      const user = requireDemoUser(db);
      const current = db.notificationPreferencesByUser[user.id] ?? this.getPreferences();
      const updated: NotificationPreference = {
        ...current,
        ...payload,
        userId: user.id,
        updatedAt: demoNowIso(),
      };
      db.notificationPreferencesByUser[user.id] = updated;
      return updated;
    });
  },
};
