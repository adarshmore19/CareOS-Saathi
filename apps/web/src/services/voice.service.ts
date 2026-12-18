import type {
  ApiEnvelope,
  SupportedLanguage,
  VoiceCapabilities,
  VoiceInterpretResult,
} from "@careos-saathi/shared-types";
import { apiRequest } from "@/lib/api-client";

export const voiceService = {
  getCapabilities(accessToken: string): Promise<ApiEnvelope<VoiceCapabilities>> {
    return apiRequest("/api/v1/voice/capabilities", {
      accessToken,
      cache: "no-store",
    });
  },

  interpret(
    payload: {
      transcript: string;
      language: SupportedLanguage;
      elderId?: string | null;
    },
    accessToken: string
  ): Promise<ApiEnvelope<VoiceInterpretResult>> {
    return apiRequest("/api/v1/voice/interpret", {
      method: "POST",
      body: payload,
      accessToken,
    });
  },
};
