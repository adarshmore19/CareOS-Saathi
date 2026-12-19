import type {
  AdminAuditLogItem,
  AdminOverview,
  Appointment,
  BenefitApplication,
  CareNotification,
  CaretakerAssignment,
  CareTask,
  ConsentRecord,
  ElderDocumentDetail,
  ElderProfile,
  EligibilityEvaluation,
  FamilyMembership,
  GovernmentScheme,
  HealthFollowup,
  InvitationSummary,
  Medication,
  MedicationLog,
  MedicationSchedule,
  NotificationPreference,
  ProfileRole,
  ProfileSummary,
  Reminder,
  SavedScheme,
  SupportedLanguage,
} from "@careos-saathi/shared-types";

export type ApplicationMode = "production" | "demo";

export type DemoRole = "ELDER" | "FAMILY" | "CARETAKER" | "ADMIN";

export interface DemoUser {
  id: string;
  role: DemoRole;
  roles: ProfileRole[];
  displayName: string;
  email: string;
  phone: string;
  preferredLanguage: SupportedLanguage;
  locationLabel: string;
  shortDescription: string;
  dashboardPath: string;
  isDemoUser: true;
}

export interface DemoSession {
  userId: string;
  role: DemoRole;
  mode: "demo";
  enteredAt: string;
}

export interface DemoCareNote {
  id: string;
  elderId: string;
  authorUserId: string;
  authorName: string;
  content: string;
  createdAt: string;
}

export interface DemoActivityLogItem {
  id: string;
  actorUserId: string | null;
  actorName: string;
  action: string;
  resourceType: string;
  resourceId: string | null;
  summary: string;
  createdAt: string;
}

export interface DemoDocumentBinary {
  mimeType: string;
  contentText: string;
  dataUrl: string;
}

export interface DemoAdminAnalytics {
  overview: AdminOverview;
  activeMedications: number;
  upcomingAppointments: number;
  openCareTasks: number;
  pendingInvitations: number;
  applicationsByStatus: Record<string, number>;
  roleBreakdown: Record<ProfileRole, number>;
}

export interface DemoDatabaseState {
  version: number;
  seededAt: string;
  users: ProfileSummary[];
  elders: ElderProfile[];
  familyMemberships: FamilyMembership[];
  caretakerAssignments: CaretakerAssignment[];
  consents: ConsentRecord[];
  invitations: InvitationSummary[];
  medications: Medication[];
  medicationSchedules: MedicationSchedule[];
  medicationLogs: MedicationLog[];
  appointments: Appointment[];
  followups: HealthFollowup[];
  careTasks: CareTask[];
  careNotes: DemoCareNote[];
  reminders: Reminder[];
  notificationsByUser: Record<string, CareNotification[]>;
  notificationPreferencesByUser: Record<string, NotificationPreference>;
  documents: ElderDocumentDetail[];
  documentContentById: Record<string, DemoDocumentBinary>;
  schemes: GovernmentScheme[];
  savedSchemesByUser: Record<string, SavedScheme[]>;
  eligibilityEvaluations: EligibilityEvaluation[];
  applications: BenefitApplication[];
  auditLogs: AdminAuditLogItem[];
  activityFeed: DemoActivityLogItem[];
}

export interface DemoApiErrorBody {
  detail: string;
  code: string;
}

export interface ApplicationApiBridge {
  request<T>(
    path: string,
    options?: {
      method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
      body?: unknown;
      accessToken?: string;
      headers?: Record<string, string>;
      cache?: RequestCache;
      timeoutMs?: number;
    }
  ): Promise<T>;
  upload<T>(path: string, formData: FormData, accessToken?: string, timeoutMs?: number): Promise<T>;
  blob(
    path: string,
    accessToken?: string,
    timeoutMs?: number
  ): Promise<{ blob: Blob; mimeType: string }>;
}

export interface ApplicationServices {
  mode: ApplicationMode;
  api: ApplicationApiBridge;
}
