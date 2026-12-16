import type {
  ApiEnvelope,
  CaretakerAssignment,
  ConsentRecord,
  ElderProfile,
  ElderRelationshipsBundle,
  FamilyMembership,
  InvitationSummary,
  OnboardingResult,
  ProfileSummary,
  SupportedLanguage,
  UserRole,
} from "@careos-saathi/shared-types";
import { apiRequest } from "@/lib/api-client";

export interface CreateElderInput {
  fullName: string;
  dateOfBirth?: string | null;
  gender?: string | null;
  phone?: string | null;
  preferredLanguage?: SupportedLanguage;
  address?: string | null;
  relationship?: string;
}

export interface OnboardingInput {
  role: UserRole;
  fullName: string;
  phone?: string | null;
  preferredLanguage: SupportedLanguage;
  acceptedPrivacyConsent: true;
  elderProfile?: CreateElderInput;
}

export interface CreateInvitationInput {
  inviteeEmail: string;
  intendedRole: "FAMILY" | "CARETAKER";
  relationship?: string;
  permissionLevel: string;
}

export const identityService = {
  getMyProfile(accessToken: string): Promise<ApiEnvelope<ProfileSummary>> {
    return apiRequest("/api/v1/profiles/me", { accessToken, cache: "no-store" });
  },

  updateMyProfile(
    payload: { fullName?: string; phone?: string | null; preferredLanguage?: SupportedLanguage },
    accessToken: string
  ): Promise<ApiEnvelope<ProfileSummary>> {
    return apiRequest("/api/v1/profiles/me", {
      method: "PATCH",
      body: payload,
      accessToken,
    });
  },

  completeOnboarding(
    payload: OnboardingInput,
    accessToken: string
  ): Promise<ApiEnvelope<OnboardingResult>> {
    return apiRequest("/api/v1/auth/onboarding", {
      method: "POST",
      body: payload,
      accessToken,
    });
  },

  listElders(accessToken: string): Promise<ApiEnvelope<ElderProfile[]>> {
    return apiRequest("/api/v1/elders", { accessToken, cache: "no-store" });
  },

  createElder(payload: CreateElderInput, accessToken: string): Promise<ApiEnvelope<ElderProfile>> {
    return apiRequest("/api/v1/elders", {
      method: "POST",
      body: payload,
      accessToken,
    });
  },

  updateElder(
    elderId: string,
    payload: Partial<CreateElderInput>,
    accessToken: string
  ): Promise<ApiEnvelope<ElderProfile>> {
    return apiRequest(`/api/v1/elders/${elderId}`, {
      method: "PATCH",
      body: payload,
      accessToken,
    });
  },

  getElderRelationships(
    elderId: string,
    accessToken: string
  ): Promise<ApiEnvelope<ElderRelationshipsBundle>> {
    return apiRequest(`/api/v1/elders/${elderId}/relationships`, {
      accessToken,
      cache: "no-store",
    });
  },

  createInvitation(
    elderId: string,
    payload: CreateInvitationInput,
    accessToken: string
  ): Promise<ApiEnvelope<InvitationSummary>> {
    return apiRequest(`/api/v1/elders/${elderId}/invitations`, {
      method: "POST",
      body: payload,
      accessToken,
    });
  },

  acceptInvitation(token: string, accessToken: string): Promise<ApiEnvelope<InvitationSummary>> {
    return apiRequest("/api/v1/invitations/accept", {
      method: "POST",
      body: { token },
      accessToken,
    });
  },

  revokeInvitation(
    invitationId: string,
    accessToken: string
  ): Promise<ApiEnvelope<InvitationSummary>> {
    return apiRequest(`/api/v1/invitations/${invitationId}/revoke`, {
      method: "POST",
      accessToken,
    });
  },

  requestFamilyConnection(
    payload: { elderEmail: string; relationship: string },
    accessToken: string
  ): Promise<ApiEnvelope<{ message: string }>> {
    return apiRequest("/api/v1/invitations/family-requests", {
      method: "POST",
      body: payload,
      accessToken,
    });
  },

  approveFamilyMembership(
    elderId: string,
    membershipId: string,
    accessToken: string
  ): Promise<ApiEnvelope<FamilyMembership>> {
    return apiRequest(`/api/v1/elders/${elderId}/family-memberships/${membershipId}/approve`, {
      method: "POST",
      accessToken,
    });
  },

  revokeFamilyMembership(
    elderId: string,
    membershipId: string,
    accessToken: string
  ): Promise<ApiEnvelope<FamilyMembership>> {
    return apiRequest(`/api/v1/elders/${elderId}/family-memberships/${membershipId}/revoke`, {
      method: "POST",
      accessToken,
    });
  },

  revokeCaretakerAssignment(
    elderId: string,
    assignmentId: string,
    accessToken: string
  ): Promise<ApiEnvelope<CaretakerAssignment>> {
    return apiRequest(`/api/v1/elders/${elderId}/caretaker-assignments/${assignmentId}/revoke`, {
      method: "POST",
      accessToken,
    });
  },

  listConsents(elderId: string, accessToken: string): Promise<ApiEnvelope<ConsentRecord[]>> {
    return apiRequest(`/api/v1/elders/${elderId}/consents`, {
      accessToken,
      cache: "no-store",
    });
  },

  revokeConsent(
    elderId: string,
    consentId: string,
    accessToken: string
  ): Promise<ApiEnvelope<ConsentRecord>> {
    return apiRequest(`/api/v1/elders/${elderId}/consents/${consentId}/revoke`, {
      method: "POST",
      accessToken,
    });
  },
};
