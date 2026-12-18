export type ServiceStatus = "ok" | "degraded" | "unavailable";

export type SupportedLanguage = "en" | "hi" | "mr";

export type UserRole = "ELDER" | "FAMILY" | "CARETAKER";

export type ProfileRole = UserRole | "ADMIN";

export type FamilyPermissionLevel = "VIEW_ONLY" | "CARE_MANAGER" | "FULL_GUARDIAN";

export type CaretakerPermissionLevel = "VIEW_ONLY" | "CARE_ASSISTANT";

export type MembershipStatus = "PENDING" | "ACTIVE" | "REVOKED";

export type CaretakerAssignmentStatus = "ACTIVE" | "REVOKED";

export type ConsentStatus = "GRANTED" | "REVOKED";

export type Permission =
  | "VIEW_PROFILE"
  | "EDIT_PROFILE"
  | "VIEW_CARE"
  | "MANAGE_CARE"
  | "VIEW_DOCUMENTS"
  | "MANAGE_DOCUMENTS"
  | "MANAGE_FAMILY"
  | "MANAGE_APPLICATIONS";

export interface ApiMeta {
  version: string;
  environment: string;
  timestamp: string;
}

export interface ApiEnvelope<T> {
  status: "success" | "error";
  data: T;
  meta: ApiMeta;
}

export interface HealthData {
  service: string;
  healthy: boolean;
}

export interface DependencyCheck {
  status: ServiceStatus;
  latencyMs: number | null;
}

export interface ReadinessData {
  service: string;
  ready: boolean;
  dependencies: {
    database: DependencyCheck;
    redis: DependencyCheck;
  };
}

export interface ApiMetadataData {
  name: string;
  version: string;
  environment: string;
  supportedLanguages: readonly SupportedLanguage[];
  domains: readonly string[];
}

export interface ApiErrorDetail {
  code: string;
  message: string;
  requestId?: string;
}

export interface ApiErrorResponse {
  status: "error";
  error: ApiErrorDetail;
  meta: ApiMeta;
}

export interface ProfileSummary {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  preferredLanguage: SupportedLanguage;
  avatarUrl: string | null;
  onboardingCompleted: boolean;
  roles: ProfileRole[];
  createdAt: string;
  updatedAt: string;
}

export interface ElderProfile {
  id: string;
  userId: string | null;
  createdByUserId: string;
  fullName: string;
  dateOfBirth: string | null;
  gender: string | null;
  phone: string | null;
  preferredLanguage: SupportedLanguage;
  address: string | null;
  accessRole?: UserRole | null;
  permissionLevel?: string | null;
  permissions?: Permission[];
  createdAt: string;
  updatedAt: string;
}

export interface FamilyMembership {
  id: string;
  elderId: string;
  familyUserId: string;
  familyFullName: string | null;
  familyEmail: string | null;
  relationship: string;
  permissionLevel: FamilyPermissionLevel;
  status: MembershipStatus;
  createdAt: string;
  updatedAt: string;
}

export interface CaretakerAssignment {
  id: string;
  elderId: string;
  caretakerUserId: string;
  caretakerFullName: string | null;
  caretakerEmail: string | null;
  permissionLevel: CaretakerPermissionLevel;
  status: CaretakerAssignmentStatus;
  assignedAt: string;
  revokedAt: string | null;
}

export interface ConsentRecord {
  id: string;
  elderId: string;
  grantedByUserId: string;
  consentType: string;
  status: ConsentStatus;
  grantedAt: string;
  revokedAt: string | null;
}

export interface InvitationSummary {
  id: string;
  elderId: string;
  invitedByUserId: string;
  inviteeEmail: string;
  intendedRole: "FAMILY" | "CARETAKER";
  relationship: string | null;
  permissionLevel: string;
  expiresAt: string;
  acceptedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
  devPreviewToken?: string | null;
}

export interface ElderRelationshipsBundle {
  elderId: string;
  familyMemberships: FamilyMembership[];
  caretakerAssignments: CaretakerAssignment[];
  invitations: InvitationSummary[];
}

export interface OnboardingResult {
  profile: ProfileSummary;
  elderProfile: ElderProfile | null;
  consentRecorded: boolean;
}

export type MedicationStatus = "ACTIVE" | "PAUSED" | "COMPLETED" | "DISCONTINUED";
export type ScheduleType = "DAILY" | "MULTIPLE_DAILY" | "WEEKDAYS" | "CUSTOM";
export type MedicationLogStatus = "TAKEN" | "SKIPPED" | "MISSED";
export type UserMedicationLogStatus = "TAKEN" | "SKIPPED";
export type AppointmentStatus = "SCHEDULED" | "COMPLETED" | "CANCELLED" | "RESCHEDULED";
export type FollowupStatus = "PENDING" | "COMPLETED" | "CANCELLED";
export type TaskPriority = "LOW" | "NORMAL" | "HIGH";
export type TaskStatus = "PENDING" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
export type ReminderType = "MEDICATION" | "APPOINTMENT" | "FOLLOWUP" | "CARE_TASK" | "MISSED_DOSE";
export type ReminderStatus = "PENDING" | "SENT" | "FAILED" | "CANCELLED";
export type DeliveryChannel = "IN_APP" | "EMAIL";

export interface PaginatedItems<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

export interface RecurrenceConfig {
  times: string[];
  weekdays: number[];
  intervalDays?: number | null;
}

export interface Medication {
  id: string;
  elderId: string;
  name: string;
  description: string | null;
  dosage: string;
  dosageUnit: string | null;
  instructions: string | null;
  prescribedBy: string | null;
  startDate: string;
  endDate: string | null;
  status: MedicationStatus;
  createdByUserId: string;
  createdAt: string;
  updatedAt: string;
}

export interface MedicationSchedule {
  id: string;
  medicationId: string;
  elderId: string;
  scheduleType: ScheduleType;
  scheduledTime: string;
  recurrenceConfig: RecurrenceConfig;
  timezone: string;
  startDate: string;
  endDate: string | null;
  isActive: boolean;
  createdByUserId: string;
  createdAt: string;
  updatedAt: string;
}

export interface MedicationLog {
  id: string;
  elderId: string;
  medicationId: string;
  scheduleId: string | null;
  scheduledFor: string;
  recordedAt: string;
  status: MedicationLogStatus;
  recordedByUserId: string | null;
  isAutoDetected: boolean;
  notes: string | null;
  createdAt: string;
}

export interface Appointment {
  id: string;
  elderId: string;
  title: string;
  doctorName: string | null;
  hospitalOrClinic: string | null;
  appointmentType: string;
  scheduledAt: string;
  timezone: string;
  location: string | null;
  notes: string | null;
  status: AppointmentStatus;
  createdByUserId: string;
  createdAt: string;
  updatedAt: string;
}

export interface HealthFollowup {
  id: string;
  elderId: string;
  title: string;
  description: string;
  dueAt: string;
  timezone: string;
  status: FollowupStatus;
  relatedAppointmentId: string | null;
  createdByUserId: string;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CareTask {
  id: string;
  elderId: string;
  title: string;
  description: string | null;
  category: string;
  dueAt: string | null;
  timezone: string;
  assignedToUserId: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  createdByUserId: string;
  completedByUserId: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Reminder {
  id: string;
  elderId: string;
  reminderType: ReminderType;
  relatedResourceType: string;
  relatedResourceId: string;
  scheduledFor: string;
  timezone: string;
  status: ReminderStatus;
  deliveryChannel: DeliveryChannel;
  attempts: number;
  nextRetryAt: string | null;
  sentAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ReminderSyncResult {
  remindersCreated: number;
  remindersCancelled: number;
  remindersDispatched: number;
  remindersFailed: number;
  missedLogsRecorded: number;
}

export interface CareNotification {
  id: string;
  recipientUserId: string;
  elderId: string;
  notificationType: string;
  title: string;
  body: string;
  relatedResourceType: string | null;
  relatedResourceId: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface UnreadCount {
  unreadCount: number;
}

export interface ScheduledOccurrence {
  scheduleId: string;
  medicationId: string;
  medicationName: string;
  dosage: string;
  dosageUnit: string | null;
  timezone: string;
  scheduledFor: string;
  log: MedicationLog | null;
}

export interface CareOverview {
  elderId: string;
  activeMedicationsCount: number;
  todayOccurrences: ScheduledOccurrence[];
  missedRecordings: MedicationLog[];
  upcomingAppointments: Appointment[];
  pendingFollowups: HealthFollowup[];
  pendingTasks: CareTask[];
  upcomingReminders: Reminder[];
}

export interface NotificationPreference {
  userId: string;
  medicationReminders: boolean;
  appointmentReminders: boolean;
  taskReminders: boolean;
  documentExpiryAlerts: boolean;
  applicationUpdates: boolean;
  schemeUpdates: boolean;
  quietHoursStart: string | null;
  quietHoursEnd: string | null;
  preferredChannel: DeliveryChannel;
  updatedAt: string;
}

export type DocumentCategory =
  | "AADHAAR"
  | "PAN"
  | "VOTER_ID"
  | "INCOME_CERTIFICATE"
  | "CASTE_CERTIFICATE"
  | "DISABILITY_CERTIFICATE"
  | "MEDICAL_PRESCRIPTION"
  | "MEDICAL_REPORT"
  | "PENSION_DOCUMENT"
  | "BANK_DOCUMENT"
  | "OTHER_GOVERNMENT_DOCUMENT";

export type OcrStatus = "PENDING" | "PROCESSING" | "COMPLETED" | "FAILED" | "UNSUPPORTED";

export interface DocumentHistoryEvent {
  id: string;
  documentId: string;
  elderId: string;
  actorUserId: string;
  eventType:
    | "UPLOADED"
    | "METADATA_UPDATED"
    | "OCR_PROCESSED"
    | "OCR_FAILED"
    | "FIELDS_CORRECTED"
    | "ARCHIVED"
    | "DELETED";
  summary: string;
  createdAt: string;
}

export interface ElderDocument {
  id: string;
  elderId: string;
  uploadedByUserId: string;
  title: string;
  category: DocumentCategory;
  description: string | null;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  storageBucket: string;
  issueDate: string | null;
  expiryDate: string | null;
  ocrStatus: OcrStatus;
  ocrProvider: string | null;
  ocrRawText: string | null;
  ocrExtractedFields: Record<string, unknown>;
  verifiedFields: Record<string, unknown>;
  isVerifiedByUser: boolean;
  verifiedByUserId: string | null;
  verifiedAt: string | null;
  ocrError: string | null;
  isArchived: boolean;
  isExpiringSoon: boolean;
  isExpired: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ElderDocumentDetail extends ElderDocument {
  history: DocumentHistoryEvent[];
  previewUrl: string;
}

export type AuthorityLevel = "CENTRAL" | "STATE";

export type SchemeCategory =
  | "SENIOR_CITIZEN_WELFARE"
  | "PENSION"
  | "HEALTHCARE"
  | "FINANCIAL_ASSISTANCE"
  | "DISABILITY_SUPPORT"
  | "HOUSING"
  | "FOOD_SECURITY"
  | "STATE_WELFARE"
  | "CENTRAL_WELFARE";

export type SchemeSourceType = "VERIFIED_OFFICIAL" | "ADMIN_MANAGED" | "UNVERIFIED_COMMUNITY";

export interface GovernmentScheme {
  id: string;
  slug: string;
  title: string;
  titleHi: string | null;
  titleMr: string | null;
  authority: string;
  authorityLevel: AuthorityLevel;
  stateCode: string | null;
  category: SchemeCategory;
  description: string;
  benefitsSummary: string;
  applicationProcess: string;
  officialSourceUrl: string;
  requiredDocumentCategories: string[];
  eligibilityRules: Record<string, unknown>[];
  ruleVersion: string;
  isVerified: boolean;
  sourceType: SchemeSourceType;
  lastVerifiedAt: string | null;
  isActive: boolean;
  isSaved: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SavedScheme {
  id: string;
  userId: string;
  elderId: string | null;
  scheme: GovernmentScheme;
  notes: string | null;
  createdAt: string;
}

export interface SchemeCompareResult {
  schemes: GovernmentScheme[];
  allRequiredDocuments: string[];
}

export type EligibilityResultStatus =
  | "ELIGIBLE"
  | "POTENTIALLY_ELIGIBLE"
  | "INELIGIBLE"
  | "INSUFFICIENT_INFO";

export interface EvaluatedRuleExplanation {
  rule_id: string;
  field: string;
  label: string;
  source: string;
  mandatory: boolean;
  outcome: "MATCHED" | "UNMET" | "MISSING_INPUT";
  explanation: string;
}

export interface EligibilityEvaluation {
  id: string;
  elderId: string;
  schemeId: string;
  schemeTitle: string;
  evaluatedByUserId: string;
  ruleVersion: string;
  resultStatus: EligibilityResultStatus;
  inputSnapshot: Record<string, unknown>;
  matchedRules: EvaluatedRuleExplanation[];
  unmetRules: EvaluatedRuleExplanation[];
  missingInputs: string[];
  missingDocuments: string[];
  contradictions: string[];
  ruleSources: string[];
  disclaimer: string;
  evaluatedAt: string;
  createdAt: string;
}

export type ApplicationStatus =
  | "DRAFT"
  | "READY_FOR_REVIEW"
  | "SUBMITTED"
  | "UNDER_REVIEW"
  | "ADDITIONAL_INFORMATION_REQUIRED"
  | "APPROVED"
  | "REJECTED"
  | "WITHDRAWN";

export type SubmissionMode = "GUIDED_MANUAL" | "OFFICIAL_PORTAL_REDIRECT";

export interface ApplicationDocumentItem {
  id: string;
  applicationId: string;
  documentId: string;
  elderId: string;
  requiredCategory: string | null;
  attachedByUserId: string;
  notes: string | null;
  documentTitle: string | null;
  documentCategory: string | null;
  createdAt: string;
}

export interface ApplicationStatusHistoryItem {
  id: string;
  applicationId: string;
  elderId: string;
  changedByUserId: string;
  fromStatus: string | null;
  toStatus: string;
  notes: string | null;
  createdAt: string;
}

export interface BenefitApplication {
  id: string;
  elderId: string;
  schemeId: string;
  schemeTitle: string | null;
  eligibilityEvaluationId: string | null;
  createdByUserId: string;
  status: ApplicationStatus;
  applicantSnapshot: Record<string, unknown>;
  submissionMode: SubmissionMode;
  officialPortalUrl: string | null;
  manualSubmissionNotice: string;
  externalReferenceNumber: string | null;
  submittedAt: string | null;
  lastStatusChangedAt: string | null;
  nextFollowupAt: string | null;
  attachedDocuments: ApplicationDocumentItem[];
  history: ApplicationStatusHistoryItem[];
  createdAt: string;
  updatedAt: string;
}

export interface VoiceCapabilities {
  providerMode: string;
  supportedLanguages: SupportedLanguage[];
  browserSpeechRecommended: boolean;
  serverSttConfigured: boolean;
  privacyNotice: string;
}

export interface VoiceInterpretResult {
  transcript: string;
  language: SupportedLanguage;
  intent: string;
  confidence: number;
  spokenResponse: string;
  requiresConfirmation: boolean;
  confirmationPrompt: string | null;
  targetRoute: string | null;
  suggestedPayload: Record<string, unknown>;
  providerMode: string;
}

export interface AdminOverview {
  totalProfiles: number;
  totalElders: number;
  totalDocuments: number;
  totalSchemes: number;
  verifiedSchemes: number;
  totalApplications: number;
  storageMode: string;
  ocrProvider: string;
  voiceProvider: string;
  emailProvider: string;
}

export interface AdminAuditLogItem {
  id: string;
  actorUserId: string | null;
  action: string;
  resourceType: string;
  resourceId: string | null;
  createdAt: string;
}
