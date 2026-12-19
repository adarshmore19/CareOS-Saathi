import type {
  AdminAuditLogItem,
  AdminOverview,
  ApiEnvelope,
  ApplicationStatus,
  AuthorityLevel,
  BenefitApplication,
  CareNotification,
  ElderDocument,
  ElderProfile,
  GovernmentScheme,
  ProfileSummary,
  SchemeCategory,
  SchemeSourceType,
} from "@careos-saathi/shared-types";
import type { DemoActivityLogItem, DemoAdminAnalytics } from "@/demo";
import { apiRequest } from "@/lib/api-client";

export interface AdminSchemeInput {
  slug: string;
  title: string;
  titleHi?: string | null;
  titleMr?: string | null;
  authority: string;
  authorityLevel: AuthorityLevel;
  stateCode?: string | null;
  category: SchemeCategory;
  description: string;
  benefitsSummary: string;
  applicationProcess: string;
  officialSourceUrl: string;
  requiredDocumentCategories: string[];
  eligibilityRules: Record<string, unknown>[];
  ruleVersion?: string;
  isVerified?: boolean;
  sourceType?: SchemeSourceType;
  isActive?: boolean;
}

export const adminService = {
  getOverview(accessToken: string): Promise<ApiEnvelope<AdminOverview>> {
    return apiRequest("/api/v1/admin/overview", { accessToken, cache: "no-store" });
  },

  listSchemes(accessToken: string): Promise<ApiEnvelope<GovernmentScheme[]>> {
    return apiRequest("/api/v1/admin/schemes", { accessToken, cache: "no-store" });
  },

  createScheme(
    payload: AdminSchemeInput,
    accessToken: string
  ): Promise<ApiEnvelope<GovernmentScheme>> {
    return apiRequest("/api/v1/admin/schemes", {
      method: "POST",
      body: payload,
      accessToken,
    });
  },

  updateScheme(
    schemeId: string,
    payload: Partial<AdminSchemeInput>,
    accessToken: string
  ): Promise<ApiEnvelope<GovernmentScheme>> {
    return apiRequest(`/api/v1/admin/schemes/${schemeId}`, {
      method: "PATCH",
      body: payload,
      accessToken,
    });
  },

  listAuditLogs(accessToken: string, limit = 50): Promise<ApiEnvelope<AdminAuditLogItem[]>> {
    return apiRequest(`/api/v1/admin/audit-logs?limit=${limit}`, {
      accessToken,
      cache: "no-store",
    });
  },

  getAnalytics(accessToken: string): Promise<ApiEnvelope<DemoAdminAnalytics>> {
    return apiRequest("/api/v1/admin/analytics", { accessToken, cache: "no-store" });
  },

  listUsers(accessToken: string): Promise<ApiEnvelope<ProfileSummary[]>> {
    return apiRequest("/api/v1/admin/users", { accessToken, cache: "no-store" });
  },

  listElders(accessToken: string): Promise<ApiEnvelope<ElderProfile[]>> {
    return apiRequest("/api/v1/admin/elders", { accessToken, cache: "no-store" });
  },

  listDocuments(accessToken: string): Promise<ApiEnvelope<ElderDocument[]>> {
    return apiRequest("/api/v1/admin/documents", { accessToken, cache: "no-store" });
  },

  listApplications(accessToken: string): Promise<ApiEnvelope<BenefitApplication[]>> {
    return apiRequest("/api/v1/admin/applications", { accessToken, cache: "no-store" });
  },

  reviewApplication(
    applicationId: string,
    payload: { status: ApplicationStatus; notes?: string },
    accessToken: string
  ): Promise<ApiEnvelope<BenefitApplication>> {
    return apiRequest(`/api/v1/admin/applications/${applicationId}`, {
      method: "PATCH",
      body: payload,
      accessToken,
    });
  },

  listNotifications(accessToken: string): Promise<ApiEnvelope<CareNotification[]>> {
    return apiRequest("/api/v1/admin/notifications", { accessToken, cache: "no-store" });
  },

  listActivity(accessToken: string, limit = 50): Promise<ApiEnvelope<DemoActivityLogItem[]>> {
    return apiRequest(`/api/v1/admin/activity?limit=${limit}`, { accessToken, cache: "no-store" });
  },
};
