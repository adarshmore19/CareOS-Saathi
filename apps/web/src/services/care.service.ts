import type {
  ApiEnvelope,
  Appointment,
  AppointmentStatus,
  CareNotification,
  CareOverview,
  CareTask,
  HealthFollowup,
  Medication,
  MedicationLog,
  MedicationSchedule,
  MedicationStatus,
  NotificationPreference,
  PaginatedItems,
  RecurrenceConfig,
  Reminder,
  ReminderSyncResult,
  ScheduleType,
  TaskPriority,
  TaskStatus,
  UnreadCount,
  UserMedicationLogStatus,
} from "@careos-saathi/shared-types";
import { apiRequest } from "@/lib/api-client";

export interface MedicationInput {
  name: string;
  description?: string | null;
  dosage: string;
  dosageUnit?: string | null;
  instructions?: string | null;
  prescribedBy?: string | null;
  startDate: string;
  endDate?: string | null;
  status?: MedicationStatus;
}

export interface MedicationScheduleInput {
  medicationId: string;
  scheduleType: ScheduleType;
  scheduledTime: string;
  recurrenceConfig?: Partial<RecurrenceConfig>;
  timezone: string;
  startDate: string;
  endDate?: string | null;
}

export interface AppointmentInput {
  title: string;
  doctorName?: string | null;
  hospitalOrClinic?: string | null;
  appointmentType: string;
  scheduledAt: string;
  timezone: string;
  location?: string | null;
  notes?: string | null;
  status?: AppointmentStatus;
}

export interface HealthFollowupInput {
  title: string;
  description: string;
  dueAt: string;
  timezone: string;
  relatedAppointmentId?: string | null;
}

export interface CareTaskInput {
  title: string;
  description?: string | null;
  category: string;
  dueAt?: string | null;
  timezone: string;
  assignedToUserId?: string | null;
  priority: TaskPriority;
}

export const careService = {
  getOverview(elderId: string, accessToken: string): Promise<ApiEnvelope<CareOverview>> {
    return apiRequest(`/api/v1/elders/${elderId}/care-overview`, {
      accessToken,
      cache: "no-store",
    });
  },

  listMedications(
    elderId: string,
    accessToken: string,
    status?: MedicationStatus
  ): Promise<ApiEnvelope<PaginatedItems<Medication>>> {
    const query = status ? `?status=${encodeURIComponent(status)}` : "";
    return apiRequest(`/api/v1/elders/${elderId}/medications${query}`, {
      accessToken,
      cache: "no-store",
    });
  },

  createMedication(
    elderId: string,
    payload: MedicationInput,
    accessToken: string
  ): Promise<ApiEnvelope<Medication>> {
    return apiRequest(`/api/v1/elders/${elderId}/medications`, {
      method: "POST",
      body: payload,
      accessToken,
    });
  },

  updateMedication(
    elderId: string,
    medicationId: string,
    payload: Partial<MedicationInput>,
    accessToken: string
  ): Promise<ApiEnvelope<Medication>> {
    return apiRequest(`/api/v1/elders/${elderId}/medications/${medicationId}`, {
      method: "PATCH",
      body: payload,
      accessToken,
    });
  },

  pauseMedication(
    elderId: string,
    medicationId: string,
    accessToken: string
  ): Promise<ApiEnvelope<Medication>> {
    return apiRequest(`/api/v1/elders/${elderId}/medications/${medicationId}/pause`, {
      method: "POST",
      accessToken,
    });
  },

  resumeMedication(
    elderId: string,
    medicationId: string,
    accessToken: string
  ): Promise<ApiEnvelope<Medication>> {
    return apiRequest(`/api/v1/elders/${elderId}/medications/${medicationId}/resume`, {
      method: "POST",
      accessToken,
    });
  },

  deleteMedication(
    elderId: string,
    medicationId: string,
    accessToken: string
  ): Promise<ApiEnvelope<{ deleted: string }>> {
    return apiRequest(`/api/v1/elders/${elderId}/medications/${medicationId}`, {
      method: "DELETE",
      accessToken,
    });
  },

  listSchedules(
    elderId: string,
    accessToken: string
  ): Promise<ApiEnvelope<PaginatedItems<MedicationSchedule>>> {
    return apiRequest(`/api/v1/elders/${elderId}/medication-schedules`, {
      accessToken,
      cache: "no-store",
    });
  },

  createSchedule(
    elderId: string,
    payload: MedicationScheduleInput,
    accessToken: string
  ): Promise<ApiEnvelope<MedicationSchedule>> {
    return apiRequest(`/api/v1/elders/${elderId}/medication-schedules`, {
      method: "POST",
      body: payload,
      accessToken,
    });
  },

  deactivateSchedule(
    elderId: string,
    scheduleId: string,
    accessToken: string
  ): Promise<ApiEnvelope<MedicationSchedule>> {
    return apiRequest(`/api/v1/elders/${elderId}/medication-schedules/${scheduleId}/deactivate`, {
      method: "POST",
      accessToken,
    });
  },

  listMedicationLogs(
    elderId: string,
    accessToken: string
  ): Promise<ApiEnvelope<PaginatedItems<MedicationLog>>> {
    return apiRequest(`/api/v1/elders/${elderId}/medication-logs`, {
      accessToken,
      cache: "no-store",
    });
  },

  recordMedicationLog(
    elderId: string,
    payload: {
      medicationId: string;
      scheduleId?: string | null;
      scheduledFor: string;
      status: UserMedicationLogStatus;
      notes?: string | null;
    },
    accessToken: string
  ): Promise<ApiEnvelope<MedicationLog>> {
    return apiRequest(`/api/v1/elders/${elderId}/medication-logs`, {
      method: "POST",
      body: payload,
      accessToken,
    });
  },

  updateMedicationLog(
    elderId: string,
    logId: string,
    payload: { status?: UserMedicationLogStatus; notes?: string | null },
    accessToken: string
  ): Promise<ApiEnvelope<MedicationLog>> {
    return apiRequest(`/api/v1/elders/${elderId}/medication-logs/${logId}`, {
      method: "PATCH",
      body: payload,
      accessToken,
    });
  },

  listAppointments(
    elderId: string,
    accessToken: string
  ): Promise<ApiEnvelope<PaginatedItems<Appointment>>> {
    return apiRequest(`/api/v1/elders/${elderId}/appointments`, {
      accessToken,
      cache: "no-store",
    });
  },

  createAppointment(
    elderId: string,
    payload: AppointmentInput,
    accessToken: string
  ): Promise<ApiEnvelope<Appointment>> {
    return apiRequest(`/api/v1/elders/${elderId}/appointments`, {
      method: "POST",
      body: payload,
      accessToken,
    });
  },

  updateAppointment(
    elderId: string,
    appointmentId: string,
    payload: Partial<AppointmentInput>,
    accessToken: string
  ): Promise<ApiEnvelope<Appointment>> {
    return apiRequest(`/api/v1/elders/${elderId}/appointments/${appointmentId}`, {
      method: "PATCH",
      body: payload,
      accessToken,
    });
  },

  cancelAppointment(
    elderId: string,
    appointmentId: string,
    accessToken: string
  ): Promise<ApiEnvelope<Appointment>> {
    return apiRequest(`/api/v1/elders/${elderId}/appointments/${appointmentId}/cancel`, {
      method: "POST",
      accessToken,
    });
  },

  completeAppointment(
    elderId: string,
    appointmentId: string,
    accessToken: string
  ): Promise<ApiEnvelope<Appointment>> {
    return apiRequest(`/api/v1/elders/${elderId}/appointments/${appointmentId}/complete`, {
      method: "POST",
      accessToken,
    });
  },

  listFollowups(
    elderId: string,
    accessToken: string
  ): Promise<ApiEnvelope<PaginatedItems<HealthFollowup>>> {
    return apiRequest(`/api/v1/elders/${elderId}/followups`, {
      accessToken,
      cache: "no-store",
    });
  },

  createFollowup(
    elderId: string,
    payload: HealthFollowupInput,
    accessToken: string
  ): Promise<ApiEnvelope<HealthFollowup>> {
    return apiRequest(`/api/v1/elders/${elderId}/followups`, {
      method: "POST",
      body: payload,
      accessToken,
    });
  },

  completeFollowup(
    elderId: string,
    followupId: string,
    accessToken: string
  ): Promise<ApiEnvelope<HealthFollowup>> {
    return apiRequest(`/api/v1/elders/${elderId}/followups/${followupId}/complete`, {
      method: "POST",
      accessToken,
    });
  },

  cancelFollowup(
    elderId: string,
    followupId: string,
    accessToken: string
  ): Promise<ApiEnvelope<HealthFollowup>> {
    return apiRequest(`/api/v1/elders/${elderId}/followups/${followupId}/cancel`, {
      method: "POST",
      accessToken,
    });
  },

  listCareTasks(
    elderId: string,
    accessToken: string
  ): Promise<ApiEnvelope<PaginatedItems<CareTask>>> {
    return apiRequest(`/api/v1/elders/${elderId}/care-tasks`, {
      accessToken,
      cache: "no-store",
    });
  },

  createCareTask(
    elderId: string,
    payload: CareTaskInput,
    accessToken: string
  ): Promise<ApiEnvelope<CareTask>> {
    return apiRequest(`/api/v1/elders/${elderId}/care-tasks`, {
      method: "POST",
      body: payload,
      accessToken,
    });
  },

  assignCareTask(
    elderId: string,
    taskId: string,
    assignedToUserId: string | null,
    accessToken: string
  ): Promise<ApiEnvelope<CareTask>> {
    return apiRequest(`/api/v1/elders/${elderId}/care-tasks/${taskId}/assign`, {
      method: "POST",
      body: { assignedToUserId },
      accessToken,
    });
  },

  changeCareTaskStatus(
    elderId: string,
    taskId: string,
    status: TaskStatus,
    accessToken: string
  ): Promise<ApiEnvelope<CareTask>> {
    return apiRequest(`/api/v1/elders/${elderId}/care-tasks/${taskId}/status`, {
      method: "POST",
      body: { status },
      accessToken,
    });
  },

  completeCareTask(
    elderId: string,
    taskId: string,
    accessToken: string
  ): Promise<ApiEnvelope<CareTask>> {
    return apiRequest(`/api/v1/elders/${elderId}/care-tasks/${taskId}/complete`, {
      method: "POST",
      accessToken,
    });
  },

  deleteCareTask(
    elderId: string,
    taskId: string,
    accessToken: string
  ): Promise<ApiEnvelope<{ deleted: string }>> {
    return apiRequest(`/api/v1/elders/${elderId}/care-tasks/${taskId}`, {
      method: "DELETE",
      accessToken,
    });
  },

  listCareNotes(
    elderId: string,
    accessToken: string
  ): Promise<
    ApiEnvelope<
      Array<{
        id: string;
        elderId: string;
        authorUserId: string;
        authorName: string;
        content: string;
        createdAt: string;
      }>
    >
  > {
    return apiRequest(`/api/v1/elders/${elderId}/care-notes`, {
      accessToken,
      cache: "no-store",
    });
  },

  addCareNote(
    elderId: string,
    content: string,
    accessToken: string
  ): Promise<
    ApiEnvelope<{
      id: string;
      elderId: string;
      authorUserId: string;
      authorName: string;
      content: string;
      createdAt: string;
    }>
  > {
    return apiRequest(`/api/v1/elders/${elderId}/care-notes`, {
      method: "POST",
      body: { content },
      accessToken,
    });
  },

  listReminders(
    elderId: string,
    accessToken: string
  ): Promise<ApiEnvelope<PaginatedItems<Reminder>>> {
    return apiRequest(`/api/v1/elders/${elderId}/reminders`, {
      accessToken,
      cache: "no-store",
    });
  },

  syncReminders(
    elderId: string,
    accessToken: string,
    payload: { lookaheadHours?: number; missedGraceMinutes?: number; dispatchDue?: boolean } = {}
  ): Promise<ApiEnvelope<ReminderSyncResult>> {
    return apiRequest(`/api/v1/elders/${elderId}/reminders/sync`, {
      method: "POST",
      body: payload,
      accessToken,
    });
  },

  listNotifications(
    accessToken: string,
    unreadOnly = false
  ): Promise<ApiEnvelope<PaginatedItems<CareNotification>>> {
    const query = unreadOnly ? "?unread_only=true" : "";
    return apiRequest(`/api/v1/notifications${query}`, {
      accessToken,
      cache: "no-store",
    });
  },

  getUnreadCount(accessToken: string): Promise<ApiEnvelope<UnreadCount>> {
    return apiRequest("/api/v1/notifications/unread-count", {
      accessToken,
      cache: "no-store",
    });
  },

  markNotificationRead(
    notificationId: string,
    accessToken: string
  ): Promise<ApiEnvelope<CareNotification>> {
    return apiRequest(`/api/v1/notifications/${notificationId}/read`, {
      method: "POST",
      accessToken,
    });
  },

  markAllNotificationsRead(accessToken: string): Promise<ApiEnvelope<UnreadCount>> {
    return apiRequest("/api/v1/notifications/read-all", {
      method: "POST",
      accessToken,
    });
  },

  getNotificationPreferences(accessToken: string): Promise<ApiEnvelope<NotificationPreference>> {
    return apiRequest("/api/v1/notifications/preferences", {
      accessToken,
      cache: "no-store",
    });
  },

  updateNotificationPreferences(
    payload: Partial<Omit<NotificationPreference, "userId" | "updatedAt">>,
    accessToken: string
  ): Promise<ApiEnvelope<NotificationPreference>> {
    return apiRequest("/api/v1/notifications/preferences", {
      method: "PATCH",
      body: payload,
      accessToken,
    });
  },
};
