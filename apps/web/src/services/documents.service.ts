import type {
  ApiEnvelope,
  DocumentCategory,
  ElderDocument,
  ElderDocumentDetail,
} from "@careos-saathi/shared-types";
import { apiBlobRequest, apiRequest, apiUploadRequest } from "@/lib/api-client";

export interface DocumentUploadPayload {
  file: File;
  title: string;
  category: DocumentCategory;
  description?: string;
  issueDate?: string;
  expiryDate?: string;
  runOcr?: boolean;
}

export const documentsService = {
  listDocuments(
    elderId: string,
    accessToken: string,
    filters?: {
      category?: string;
      q?: string;
      expiringWithinDays?: number;
      includeArchived?: boolean;
    }
  ): Promise<ApiEnvelope<ElderDocument[]>> {
    const params = new URLSearchParams();
    if (filters?.category) params.set("category", filters.category);
    if (filters?.q) params.set("q", filters.q);
    if (filters?.expiringWithinDays !== undefined) {
      params.set("expiring_within_days", String(filters.expiringWithinDays));
    }
    if (filters?.includeArchived) params.set("include_archived", "true");
    const suffix = params.toString() ? `?${params.toString()}` : "";
    return apiRequest(`/api/v1/elders/${elderId}/documents${suffix}`, {
      accessToken,
      cache: "no-store",
    });
  },

  getDocument(
    elderId: string,
    documentId: string,
    accessToken: string
  ): Promise<ApiEnvelope<ElderDocumentDetail>> {
    return apiRequest(`/api/v1/elders/${elderId}/documents/${documentId}`, {
      accessToken,
      cache: "no-store",
    });
  },

  uploadDocument(
    elderId: string,
    payload: DocumentUploadPayload,
    accessToken: string
  ): Promise<ApiEnvelope<ElderDocumentDetail>> {
    const form = new FormData();
    form.append("file", payload.file);
    form.append("title", payload.title);
    form.append("category", payload.category);
    if (payload.description) form.append("description", payload.description);
    if (payload.issueDate) form.append("issue_date", payload.issueDate);
    if (payload.expiryDate) form.append("expiry_date", payload.expiryDate);
    form.append("run_ocr", String(payload.runOcr ?? true));
    return apiUploadRequest(`/api/v1/elders/${elderId}/documents`, form, accessToken);
  },

  updateMetadata(
    elderId: string,
    documentId: string,
    payload: {
      title?: string;
      category?: DocumentCategory;
      description?: string | null;
      issueDate?: string | null;
      expiryDate?: string | null;
      isArchived?: boolean;
    },
    accessToken: string
  ): Promise<ApiEnvelope<ElderDocumentDetail>> {
    return apiRequest(`/api/v1/elders/${elderId}/documents/${documentId}`, {
      method: "PATCH",
      body: payload,
      accessToken,
    });
  },

  rerunOcr(
    elderId: string,
    documentId: string,
    accessToken: string
  ): Promise<ApiEnvelope<ElderDocumentDetail>> {
    return apiRequest(`/api/v1/elders/${elderId}/documents/${documentId}/ocr`, {
      method: "POST",
      accessToken,
    });
  },

  verifyFields(
    elderId: string,
    documentId: string,
    payload: {
      verifiedFields: Record<string, unknown>;
      markVerified: boolean;
      notes?: string;
    },
    accessToken: string
  ): Promise<ApiEnvelope<ElderDocumentDetail>> {
    return apiRequest(`/api/v1/elders/${elderId}/documents/${documentId}/verify-fields`, {
      method: "PATCH",
      body: payload,
      accessToken,
    });
  },

  fetchContentBlob(
    elderId: string,
    documentId: string,
    accessToken: string
  ): Promise<{ blob: Blob; mimeType: string }> {
    return apiBlobRequest(`/api/v1/elders/${elderId}/documents/${documentId}/content`, accessToken);
  },

  deleteDocument(
    elderId: string,
    documentId: string,
    accessToken: string
  ): Promise<ApiEnvelope<{ deleted: string }>> {
    return apiRequest(`/api/v1/elders/${elderId}/documents/${documentId}`, {
      method: "DELETE",
      accessToken,
    });
  },
};
