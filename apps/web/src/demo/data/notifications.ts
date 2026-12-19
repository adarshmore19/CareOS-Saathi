import type {
  AdminAuditLogItem,
  CareNotification,
  NotificationPreference,
  Reminder,
} from "@careos-saathi/shared-types";
import {
  DEMO_ADMIN_USER_ID,
  DEMO_CARETAKER_USER_ID,
  DEMO_ELDER_USER_ID,
  DEMO_FAMILY_USER_ID,
} from "@/demo/auth/demo-users";
import { DEMO_ELDER_SAVITA_ID } from "@/demo/data/elders";
import { isoDateTimeOffset } from "@/demo/data/seed-helpers";
import type { DemoActivityLogItem } from "@/demo/types/demo-types";

export function createSeedNotifications(seededAt: string): {
  reminders: Reminder[];
  notificationsByUser: Record<string, CareNotification[]>;
  notificationPreferencesByUser: Record<string, NotificationPreference>;
  auditLogs: AdminAuditLogItem[];
  activityFeed: DemoActivityLogItem[];
} {
  const reminders: Reminder[] = [
    {
      id: "rem-demo-med-evening",
      elderId: DEMO_ELDER_SAVITA_ID,
      reminderType: "MEDICATION",
      relatedResourceType: "MEDICATION_SCHEDULE",
      relatedResourceId: "sched-demo-metformin-pm",
      scheduledFor: isoDateTimeOffset(0, 20, 30),
      timezone: "Asia/Kolkata",
      status: "PENDING",
      deliveryChannel: "IN_APP",
      attempts: 0,
      nextRetryAt: null,
      sentAt: null,
      createdAt: seededAt,
      updatedAt: seededAt,
    },
    {
      id: "rem-demo-appt-cardio",
      elderId: DEMO_ELDER_SAVITA_ID,
      reminderType: "APPOINTMENT",
      relatedResourceType: "APPOINTMENT",
      relatedResourceId: "appt-demo-cardiology",
      scheduledFor: isoDateTimeOffset(2, 9, 0),
      timezone: "Asia/Kolkata",
      status: "PENDING",
      deliveryChannel: "IN_APP",
      attempts: 0,
      nextRetryAt: null,
      sentAt: null,
      createdAt: seededAt,
      updatedAt: seededAt,
    },
  ];

  const notificationsByUser: Record<string, CareNotification[]> = {
    [DEMO_ELDER_USER_ID]: [
      {
        id: "notif-demo-elder-1",
        recipientUserId: DEMO_ELDER_USER_ID,
        elderId: DEMO_ELDER_SAVITA_ID,
        notificationType: "CARE_REMINDER",
        title: "Daily Care Routine",
        body: "An upcoming care reminder is ready for review in Demo Mode.",
        relatedResourceType: "MEDICATION_SCHEDULE",
        relatedResourceId: "sched-demo-amlodipine-am",
        readAt: null,
        createdAt: isoDateTimeOffset(0, 8, 15),
      },
      {
        id: "notif-demo-elder-2",
        recipientUserId: DEMO_ELDER_USER_ID,
        elderId: DEMO_ELDER_SAVITA_ID,
        notificationType: "DOCUMENT_EXPIRY",
        title: "Document Renewal Reminder",
        body: "Annual Income Certificate expires within 30 days.",
        relatedResourceType: "DOCUMENT",
        relatedResourceId: "doc-demo-savita-income",
        readAt: null,
        createdAt: isoDateTimeOffset(-1, 10, 0),
      },
    ],
    [DEMO_FAMILY_USER_ID]: [
      {
        id: "notif-demo-family-1",
        recipientUserId: DEMO_FAMILY_USER_ID,
        elderId: DEMO_ELDER_SAVITA_ID,
        notificationType: "MISSED_MEDICATION_CHECK",
        title: "A care reminder needs attention",
        body: "An earlier check-in window passed without a recorded confirmation for Savita Kulkarni.",
        relatedResourceType: "MEDICATION",
        relatedResourceId: "med-demo-vitamind3",
        readAt: null,
        createdAt: isoDateTimeOffset(-2, 16, 5),
      },
      {
        id: "notif-demo-family-2",
        recipientUserId: DEMO_FAMILY_USER_ID,
        elderId: DEMO_ELDER_SAVITA_ID,
        notificationType: "APPLICATION_UPDATE",
        title: "Benefit Application Under Review",
        body: "Shravanbal Seva State Pension application status is UNDER_REVIEW.",
        relatedResourceType: "BENEFIT_APPLICATION",
        relatedResourceId: "app-demo-shravanbal",
        readAt: seededAt,
        createdAt: isoDateTimeOffset(-2, 11, 35),
      },
    ],
    [DEMO_CARETAKER_USER_ID]: [
      {
        id: "notif-demo-caretaker-1",
        recipientUserId: DEMO_CARETAKER_USER_ID,
        elderId: DEMO_ELDER_SAVITA_ID,
        notificationType: "CARE_TASK_ASSIGNED",
        title: "Morning Care Task Assigned",
        body: "A high-priority care task requires attention for Savita Kulkarni.",
        relatedResourceType: "CARE_TASK",
        relatedResourceId: "task-demo-bp-reading",
        readAt: null,
        createdAt: isoDateTimeOffset(0, 7, 30),
      },
    ],
    [DEMO_ADMIN_USER_ID]: [
      {
        id: "notif-demo-admin-1",
        recipientUserId: DEMO_ADMIN_USER_ID,
        elderId: DEMO_ELDER_SAVITA_ID,
        notificationType: "SYSTEM_DEMO",
        title: "Demo Mode Active",
        body: "Synthetic dataset initialized locally in browser storage.",
        relatedResourceType: "SYSTEM",
        relatedResourceId: null,
        readAt: null,
        createdAt: seededAt,
      },
    ],
  };

  const defaultPrefs = (userId: string): NotificationPreference => ({
    userId,
    medicationReminders: true,
    appointmentReminders: true,
    taskReminders: true,
    documentExpiryAlerts: true,
    applicationUpdates: true,
    schemeUpdates: true,
    quietHoursStart: "22:00",
    quietHoursEnd: "07:00",
    preferredChannel: "IN_APP",
    updatedAt: seededAt,
  });

  const notificationPreferencesByUser: Record<string, NotificationPreference> = {
    [DEMO_ELDER_USER_ID]: defaultPrefs(DEMO_ELDER_USER_ID),
    [DEMO_FAMILY_USER_ID]: defaultPrefs(DEMO_FAMILY_USER_ID),
    [DEMO_CARETAKER_USER_ID]: defaultPrefs(DEMO_CARETAKER_USER_ID),
    [DEMO_ADMIN_USER_ID]: defaultPrefs(DEMO_ADMIN_USER_ID),
  };

  const auditLogs: AdminAuditLogItem[] = [
    {
      id: "audit-demo-1",
      actorUserId: DEMO_FAMILY_USER_ID,
      action: "APPLICATION_SUBMITTED",
      resourceType: "benefit_application",
      resourceId: "app-demo-shravanbal",
      createdAt: isoDateTimeOffset(-4, 14, 0),
    },
    {
      id: "audit-demo-2",
      actorUserId: DEMO_ELDER_USER_ID,
      action: "CONSENT_GRANTED",
      resourceType: "consent_record",
      resourceId: "consent-demo-savita-care",
      createdAt: seededAt,
    },
    {
      id: "audit-demo-3",
      actorUserId: DEMO_CARETAKER_USER_ID,
      action: "CARE_NOTE_ADDED",
      resourceType: "care_note",
      resourceId: "cnote-demo-1",
      createdAt: isoDateTimeOffset(-1, 9, 30),
    },
  ];

  const activityFeed: DemoActivityLogItem[] = [
    {
      id: "act-demo-1",
      actorUserId: DEMO_CARETAKER_USER_ID,
      actorName: "Meera Patil",
      action: "CARE_NOTE_ADDED",
      resourceType: "care_note",
      resourceId: "cnote-demo-1",
      summary: "Logged morning walk and hydration note for Savita Kulkarni",
      createdAt: isoDateTimeOffset(-1, 9, 30),
    },
    {
      id: "act-demo-2",
      actorUserId: DEMO_FAMILY_USER_ID,
      actorName: "Rahul Kulkarni",
      action: "APPLICATION_SUBMITTED",
      resourceType: "benefit_application",
      resourceId: "app-demo-shravanbal",
      summary: "Recorded Shravanbal Seva Pension reference number",
      createdAt: isoDateTimeOffset(-4, 14, 0),
    },
  ];

  return {
    reminders,
    notificationsByUser,
    notificationPreferencesByUser,
    auditLogs,
    activityFeed,
  };
}
