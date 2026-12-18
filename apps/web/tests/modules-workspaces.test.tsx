import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AdminWorkspace } from "@/components/modules/admin-workspace";
import { ApplicationsWorkspace } from "@/components/modules/applications-workspace";
import { DocumentsWorkspace } from "@/components/modules/documents-workspace";
import {
  ProfileWorkspace,
  SettingsWorkspace,
} from "@/components/modules/profile-settings-workspaces";
import { SchemesWorkspace } from "@/components/modules/schemes-workspace";
import { VoiceWorkspace } from "@/components/modules/voice-workspace";
import { LanguageProvider, useLanguage } from "@/lib/i18n/language-context";

const pushMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/documents",
}));

vi.mock("@/lib/supabase/client", () => ({
  createSupabaseBrowserClient: () => ({
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session: { access_token: "test-jwt" } } }),
    },
  }),
}));

const mockGetMyProfile = vi.fn();
const mockUpdateMyProfile = vi.fn();
const mockListElders = vi.fn();

vi.mock("@/services/identity.service", () => ({
  identityService: {
    getMyProfile: (...args: unknown[]) => mockGetMyProfile(...args),
    updateMyProfile: (...args: unknown[]) => mockUpdateMyProfile(...args),
    listElders: (...args: unknown[]) => mockListElders(...args),
  },
}));

const mockListDocuments = vi.fn();
vi.mock("@/services/documents.service", () => ({
  documentsService: {
    listDocuments: (...args: unknown[]) => mockListDocuments(...args),
    getDocument: vi.fn(),
  },
}));

const mockListSchemes = vi.fn();
const mockListEvaluations = vi.fn();
vi.mock("@/services/schemes.service", () => ({
  schemesService: {
    listSchemes: (...args: unknown[]) => mockListSchemes(...args),
    listEvaluations: (...args: unknown[]) => mockListEvaluations(...args),
    evaluateEligibility: vi.fn(),
  },
}));

const mockListApplications = vi.fn();
vi.mock("@/services/applications.service", () => ({
  applicationsService: {
    listApplications: (...args: unknown[]) => mockListApplications(...args),
  },
}));

const mockInterpret = vi.fn();
const mockGetVoiceCapabilities = vi.fn();
vi.mock("@/services/voice.service", () => ({
  voiceService: {
    getCapabilities: (...args: unknown[]) => mockGetVoiceCapabilities(...args),
    interpret: (...args: unknown[]) => mockInterpret(...args),
  },
}));

const mockGetNotificationPreferences = vi.fn();
const mockUpdateNotificationPreferences = vi.fn();
vi.mock("@/services/care.service", () => ({
  careService: {
    getNotificationPreferences: (...args: unknown[]) => mockGetNotificationPreferences(...args),
    updateNotificationPreferences: (...args: unknown[]) =>
      mockUpdateNotificationPreferences(...args),
  },
}));

const mockAdminGetOverview = vi.fn();
const mockAdminListSchemes = vi.fn();
const mockAdminListAuditLogs = vi.fn();
vi.mock("@/services/admin.service", () => ({
  adminService: {
    getOverview: (...args: unknown[]) => mockAdminGetOverview(...args),
    listSchemes: (...args: unknown[]) => mockAdminListSchemes(...args),
    listAuditLogs: (...args: unknown[]) => mockAdminListAuditLogs(...args),
  },
}));

function LangButtons() {
  const { setLanguage } = useLanguage();
  return (
    <div>
      <button type="button" onClick={() => setLanguage("hi")}>
        Switch Hindi
      </button>
      <button type="button" onClick={() => setLanguage("mr")}>
        Switch Marathi
      </button>
    </div>
  );
}

describe("Modules A-G Workspaces", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetMyProfile.mockResolvedValue({
      status: "success",
      data: {
        id: "user-1",
        fullName: "Asha Deshmukh",
        email: "asha@example.com",
        phone: null,
        preferredLanguage: "en",
        avatarUrl: null,
        onboardingCompleted: true,
        roles: ["ELDER"],
        createdAt: "2026-12-18T00:00:00Z",
        updatedAt: "2026-12-18T00:00:00Z",
      },
    });
    mockListElders.mockResolvedValue({
      status: "success",
      data: [
        {
          id: "elder-1",
          userId: "user-1",
          createdByUserId: "user-1",
          fullName: "Asha Deshmukh",
          dateOfBirth: "1954-05-12",
          gender: "FEMALE",
          phone: null,
          preferredLanguage: "mr",
          address: null,
          accessRole: "ELDER",
          permissionLevel: "OWNER",
          permissions: ["VIEW_DOCUMENTS", "MANAGE_DOCUMENTS", "MANAGE_APPLICATIONS", "VIEW_CARE"],
          createdAt: "2026-12-18T00:00:00Z",
          updatedAt: "2026-12-18T00:00:00Z",
        },
      ],
    });
    mockListDocuments.mockResolvedValue({ status: "success", data: [] });
    mockListSchemes.mockResolvedValue({
      status: "success",
      data: [
        {
          id: "scheme-1",
          slug: "maharashtra-shravanbal-seva-pension",
          title: "Shravanbal Seva Rajya Nivruttivetan Yojana",
          titleHi: "श्रवणबाल सेवा राज्य निवृत्तिवेतन योजना",
          titleMr: "श्रावणबाळ सेवा राज्य निवृत्तीवेतन योजना",
          authority: "SJSA Maharashtra",
          authorityLevel: "STATE",
          stateCode: "MH",
          category: "PENSION",
          description: "State monthly pension scheme",
          benefitsSummary: "Rs. 1,500 per month",
          applicationProcess: "Submit at Tehsildar office.",
          officialSourceUrl: "https://sjsa.maharashtra.gov.in/",
          requiredDocumentCategories: ["AADHAAR"],
          eligibilityRules: [],
          ruleVersion: "2026.1",
          isVerified: true,
          sourceType: "VERIFIED_OFFICIAL",
          lastVerifiedAt: "2026-12-18T00:00:00Z",
          isActive: true,
          isSaved: false,
          createdAt: "2026-12-18T00:00:00Z",
          updatedAt: "2026-12-18T00:00:00Z",
        },
      ],
    });
    mockListEvaluations.mockResolvedValue({ status: "success", data: [] });
    mockListApplications.mockResolvedValue({ status: "success", data: [] });
    mockGetVoiceCapabilities.mockResolvedValue({
      status: "success",
      data: {
        providerMode: "browser_hybrid",
        supportedLanguages: ["en", "hi", "mr"],
        browserSpeechRecommended: true,
        serverSttConfigured: false,
        privacyNotice: "Local transcript interpretation only.",
      },
    });
    mockGetNotificationPreferences.mockResolvedValue({
      status: "success",
      data: {
        userId: "user-1",
        medicationReminders: true,
        appointmentReminders: true,
        taskReminders: true,
        documentExpiryAlerts: true,
        applicationUpdates: true,
        schemeUpdates: true,
        quietHoursStart: "22:00",
        quietHoursEnd: "07:00",
        preferredChannel: "IN_APP",
        updatedAt: "2026-12-18T00:00:00Z",
      },
    });
    mockAdminGetOverview.mockResolvedValue({
      status: "success",
      data: {
        totalProfiles: 4,
        totalElders: 1,
        totalDocuments: 2,
        totalSchemes: 7,
        verifiedSchemes: 7,
        totalApplications: 1,
        storageMode: "local",
        ocrProvider: "tesseract_local",
        voiceProvider: "browser_hybrid",
        emailProvider: "dev_preview",
      },
    });
    mockAdminListSchemes.mockResolvedValue({ status: "success", data: [] });
    mockAdminListAuditLogs.mockResolvedValue({ status: "success", data: [] });
  });

  it("renders Documents, Schemes, and Applications workspaces cleanly", async () => {
    render(
      <LanguageProvider>
        <DocumentsWorkspace />
        <SchemesWorkspace />
        <ApplicationsWorkspace />
      </LanguageProvider>
    );

    await waitFor(() => {
      expect(screen.getByText("Elder Document Vault")).toBeInTheDocument();
      expect(screen.getByText("Government Welfare Schemes")).toBeInTheDocument();
      expect(screen.getByText("Guided Benefit Applications")).toBeInTheDocument();
    });
  });

  it("interprets voice command and renders Profile and Settings", async () => {
    mockInterpret.mockResolvedValue({
      status: "success",
      data: {
        transcript: "माझी औषधे कधी घ्यायची आहेत?",
        language: "mr",
        intent: "VIEW_MEDICATIONS",
        confidence: 0.9,
        spokenResponse: "तुमचे औषधांचे वेळापत्रक उघडत आहे.",
        requiresConfirmation: false,
        confirmationPrompt: null,
        targetRoute: "/medications",
        suggestedPayload: {},
        providerMode: "browser_hybrid",
      },
    });

    render(
      <LanguageProvider>
        <LangButtons />
        <VoiceWorkspace />
        <ProfileWorkspace />
        <SettingsWorkspace />
      </LanguageProvider>
    );

    await waitFor(() => {
      expect(screen.getByText("Multilingual Voice Assistant")).toBeInTheDocument();
      expect(screen.getByText("Your Identity Profile")).toBeInTheDocument();
      expect(screen.getByText("Settings & Notification Preferences")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("Switch Hindi"));
    await waitFor(() => {
      expect(screen.getByText("बहुभाषी आवाज़ सहायक")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("Switch Marathi"));
    await waitFor(() => {
      expect(screen.getByText("बहुभाषिक आवाज सहाय्यक")).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText("Heard / typed transcript (editable)"), {
      target: { value: "माझी औषधे कधी घ्यायची आहेत?" },
    });
    fireEvent.click(screen.getByRole("button", { name: /आदेश तपासा/i }));
    await waitFor(() => {
      expect(screen.getByText("तुमचे औषधांचे वेळापत्रक उघडत आहे.")).toBeInTheDocument();
    });
  });

  it("blocks non-admin users in AdminWorkspace and grants view to ADMIN", async () => {
    const { rerender } = render(
      <LanguageProvider>
        <AdminWorkspace />
      </LanguageProvider>
    );
    await waitFor(() => {
      expect(screen.getByText(/Administrator role is required/i)).toBeInTheDocument();
    });

    mockGetMyProfile.mockResolvedValue({
      status: "success",
      data: {
        id: "admin-1",
        fullName: "Admin",
        email: "admin@example.com",
        phone: null,
        preferredLanguage: "en",
        avatarUrl: null,
        onboardingCompleted: true,
        roles: ["ADMIN"],
        createdAt: "2026-12-18T00:00:00Z",
        updatedAt: "2026-12-18T00:00:00Z",
      },
    });
    rerender(
      <LanguageProvider>
        <AdminWorkspace />
      </LanguageProvider>
    );
    await waitFor(() => {
      expect(screen.getByText("Administrator Governance")).toBeInTheDocument();
    });
  });
});
