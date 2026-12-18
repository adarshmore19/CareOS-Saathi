import type {
  ApiEnvelope,
  ApplicationStatus,
  BenefitApplication,
  DocumentCategory,
  SubmissionMode,
} from "@careos-saathi/shared-types";
import { apiRequest } from "@/lib/api-client";

export const applicationsService = {
  listApplications(
    elderId: string,
    accessToken: string
  ): Promise<ApiEnvelope<BenefitApplication[]>> {
    return apiRequest(`/api/v1/elders/${elderId}/applications`, {
      accessToken,
      cache: "no-store",
    });
  },

  createApplication(
    elderId: string,
    payload: {
      schemeId: string;
      eligibilityEvaluationId?: string | null;
      applicantSnapshot?: Record<string, unknown>;
      submissionMode?: SubmissionMode;
      documentIds?: string[];
      nextFollowupAt?: string | null;
      notes?: string | null;
    },
    accessToken: string
  ): Promise<ApiEnvelope<BenefitApplication>> {
    return apiRequest(`/api/v1/elders/${elderId}/applications`, {
      method: "POST",
      body: payload,
      accessToken,
    });
  },

  updateApplication(
    elderId: string,
    applicationId: string,
    payload: {
      status?: ApplicationStatus;
      applicantSnapshot?: Record<string, unknown>;
      submissionMode?: SubmissionMode;
      externalReferenceNumber?: string | null;
      nextFollowupAt?: string | null;
      notes?: string | null;
    },
    accessToken: string
  ): Promise<ApiEnvelope<BenefitApplication>> {
    return apiRequest(`/api/v1/elders/${elderId}/applications/${applicationId}`, {
      method: "PATCH",
      body: payload,
      accessToken,
    });
  },

  attachDocument(
    elderId: string,
    applicationId: string,
    payload: {
      documentId: string;
      requiredCategory?: DocumentCategory | null;
      notes?: string | null;
    },
    accessToken: string
  ): Promise<ApiEnvelope<BenefitApplication>> {
    return apiRequest(`/api/v1/elders/${elderId}/applications/${applicationId}/documents`, {
      method: "POST",
      body: payload,
      accessToken,
    });
  },
};
