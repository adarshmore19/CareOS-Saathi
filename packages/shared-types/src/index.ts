export type ServiceStatus = "ok" | "degraded" | "unavailable";

export type SupportedLanguage = "en" | "hi" | "mr";

export type UserRole = "ELDER" | "FAMILY" | "CARETAKER";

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
  roles: UserRole[];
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
