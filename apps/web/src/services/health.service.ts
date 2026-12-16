import type {
  ApiEnvelope,
  ApiMetadataData,
  HealthData,
  ReadinessData,
} from "@careos-saathi/shared-types";
import { apiRequest } from "@/lib/api-client";

export const healthService = {
  getLiveness(): Promise<ApiEnvelope<HealthData>> {
    return apiRequest<ApiEnvelope<HealthData>>("/health", { cache: "no-store" });
  },

  getReadiness(): Promise<ApiEnvelope<ReadinessData>> {
    return apiRequest<ApiEnvelope<ReadinessData>>("/health/ready", { cache: "no-store" });
  },

  getApiMetadata(): Promise<ApiEnvelope<ApiMetadataData>> {
    return apiRequest<ApiEnvelope<ApiMetadataData>>("/api/v1", { cache: "no-store" });
  },
};
