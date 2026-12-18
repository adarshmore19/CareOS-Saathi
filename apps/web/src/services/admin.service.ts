import type {
  AdminAuditLogItem,
  AdminOverview,
  ApiEnvelope,
  AuthorityLevel,
  GovernmentScheme,
  SchemeCategory,
  SchemeSourceType,
} from "@careos-saathi/shared-types";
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
};
