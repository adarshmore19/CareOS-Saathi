import type {
  ApiEnvelope,
  EligibilityEvaluation,
  GovernmentScheme,
  SavedScheme,
  SchemeCompareResult,
} from "@careos-saathi/shared-types";
import { apiRequest } from "@/lib/api-client";

export interface EligibilityCheckInput {
  age?: number | null;
  stateCode?: string | null;
  district?: string | null;
  annualIncomeInr?: number | null;
  bplStatus?: boolean | null;
  disabilityPercent?: number | null;
  gender?: string | null;
  isWidow?: boolean | null;
  hasOtherPension?: boolean | null;
  availableDocumentCategories?: string[];
}

export const schemesService = {
  listSchemes(
    accessToken: string,
    filters?: {
      category?: string;
      authorityLevel?: string;
      stateCode?: string;
      q?: string;
    }
  ): Promise<ApiEnvelope<GovernmentScheme[]>> {
    const params = new URLSearchParams();
    if (filters?.category) params.set("category", filters.category);
    if (filters?.authorityLevel) params.set("authority_level", filters.authorityLevel);
    if (filters?.stateCode) params.set("state_code", filters.stateCode);
    if (filters?.q) params.set("q", filters.q);
    const suffix = params.toString() ? `?${params.toString()}` : "";
    return apiRequest(`/api/v1/schemes${suffix}`, { accessToken, cache: "no-store" });
  },

  getScheme(schemeId: string, accessToken: string): Promise<ApiEnvelope<GovernmentScheme>> {
    return apiRequest(`/api/v1/schemes/${schemeId}`, { accessToken, cache: "no-store" });
  },

  listSavedSchemes(accessToken: string): Promise<ApiEnvelope<SavedScheme[]>> {
    return apiRequest("/api/v1/schemes/saved", { accessToken, cache: "no-store" });
  },

  saveScheme(
    schemeId: string,
    payload: { elderId?: string | null; notes?: string | null },
    accessToken: string
  ): Promise<ApiEnvelope<SavedScheme>> {
    return apiRequest(`/api/v1/schemes/${schemeId}/save`, {
      method: "POST",
      body: payload,
      accessToken,
    });
  },

  unsaveScheme(schemeId: string, accessToken: string): Promise<ApiEnvelope<{ removed: string }>> {
    return apiRequest(`/api/v1/schemes/${schemeId}/save`, {
      method: "DELETE",
      accessToken,
    });
  },

  compareSchemes(
    schemeIds: string[],
    accessToken: string
  ): Promise<ApiEnvelope<SchemeCompareResult>> {
    const params = new URLSearchParams();
    for (const id of schemeIds) params.append("ids", id);
    return apiRequest(`/api/v1/schemes/compare?${params.toString()}`, {
      accessToken,
      cache: "no-store",
    });
  },

  evaluateEligibility(
    elderId: string,
    schemeId: string,
    payload: EligibilityCheckInput,
    accessToken: string
  ): Promise<ApiEnvelope<EligibilityEvaluation>> {
    return apiRequest(`/api/v1/elders/${elderId}/schemes/${schemeId}/evaluate`, {
      method: "POST",
      body: payload,
      accessToken,
    });
  },

  listEvaluations(
    elderId: string,
    accessToken: string,
    schemeId?: string
  ): Promise<ApiEnvelope<EligibilityEvaluation[]>> {
    const query = schemeId ? `?scheme_id=${encodeURIComponent(schemeId)}` : "";
    return apiRequest(`/api/v1/elders/${elderId}/eligibility-evaluations${query}`, {
      accessToken,
      cache: "no-store",
    });
  },
};
