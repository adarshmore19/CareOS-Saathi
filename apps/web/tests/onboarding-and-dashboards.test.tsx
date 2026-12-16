import fs from "node:fs";
import path from "node:path";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CaretakerDashboard } from "@/components/dashboard/caretaker-dashboard";
import { DashboardRouter } from "@/components/dashboard/dashboard-router";
import { ElderDashboard } from "@/components/dashboard/elder-dashboard";
import { FamilyDashboard } from "@/components/dashboard/family-dashboard";
import { OnboardingWizard } from "@/components/onboarding/onboarding-wizard";
import { LanguageProvider } from "@/lib/i18n/language-context";

const replaceMock = vi.fn();
const pushMock = vi.fn();
const refreshMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, replace: replaceMock, refresh: refreshMock }),
  usePathname: () => "/dashboard",
}));

const mockGetSession = vi.fn();
vi.mock("@/lib/supabase/client", () => ({
  createSupabaseBrowserClient: () => ({
    auth: {
      getSession: mockGetSession,
    },
  }),
}));

const mockGetMyProfile = vi.fn();
const mockCompleteOnboarding = vi.fn();
const mockListElders = vi.fn();
const mockGetElderRelationships = vi.fn();
const mockListConsents = vi.fn();

vi.mock("@/services/identity.service", () => ({
  identityService: {
    getMyProfile: (...args: unknown[]) => mockGetMyProfile(...args),
    completeOnboarding: (...args: unknown[]) => mockCompleteOnboarding(...args),
    listElders: (...args: unknown[]) => mockListElders(...args),
    getElderRelationships: (...args: unknown[]) => mockGetElderRelationships(...args),
    listConsents: (...args: unknown[]) => mockListConsents(...args),
    acceptInvitation: vi.fn(),
    createElder: vi.fn(),
    updateElder: vi.fn(),
    createInvitation: vi.fn(),
    requestFamilyConnection: vi.fn(),
  },
}));

describe("Onboarding, Role Routing, Dashboards, and Bundle Security", () => {
  it("completes multi-step elder onboarding with consent", async () => {
    mockGetSession.mockResolvedValue({
      data: { session: { access_token: "jwt-123", user: { user_metadata: {} } } },
    });
    mockGetMyProfile.mockRejectedValueOnce({ status: 404 });
    mockCompleteOnboarding.mockResolvedValueOnce({ data: { profile: { id: "u1" } } });

    render(
      <LanguageProvider>
        <OnboardingWizard />
      </LanguageProvider>
    );

    await waitFor(() => {
      expect(screen.getByRole("radio", { name: /I am an elder/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Continue/i }));
    fireEvent.change(screen.getByLabelText("Full name"), {
      target: { value: "Asha Deshmukh" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Continue/i }));
    fireEvent.click(screen.getByRole("button", { name: /Review & consent/i }));
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: /Complete onboarding/i }));

    await waitFor(() => {
      expect(mockCompleteOnboarding).toHaveBeenCalledTimes(1);
      expect(pushMock).toHaveBeenCalledWith("/dashboard/elder");
    });
  });

  it("routes single-role users to their role-specific dashboard", async () => {
    mockGetSession.mockResolvedValue({
      data: { session: { access_token: "jwt-123" } },
    });
    mockGetMyProfile.mockResolvedValue({
      data: {
        id: "u2",
        fullName: "Priya Rao",
        email: "priya@example.com",
        phone: null,
        preferredLanguage: "en",
        avatarUrl: null,
        onboardingCompleted: true,
        roles: ["FAMILY"],
        createdAt: "2026-12-15T00:00:00Z",
        updatedAt: "2026-12-15T00:00:00Z",
      },
    });
    mockListElders.mockResolvedValue({ data: [] });

    render(
      <LanguageProvider>
        <DashboardRouter />
      </LanguageProvider>
    );

    await waitFor(() => {
      expect(replaceMock).toHaveBeenCalledWith("/dashboard/family");
    });
  });

  it("renders Elder, Family, and Caretaker dashboards with scoped data", async () => {
    mockGetSession.mockResolvedValue({
      data: { session: { access_token: "jwt-123" } },
    });
    mockGetMyProfile.mockResolvedValue({
      data: {
        id: "u1",
        fullName: "Mohan Rao",
        email: "mohan@example.com",
        phone: null,
        preferredLanguage: "en",
        avatarUrl: null,
        onboardingCompleted: true,
        roles: ["ELDER"],
        createdAt: "2026-12-15T00:00:00Z",
        updatedAt: "2026-12-15T00:00:00Z",
      },
    });
    mockListElders.mockResolvedValue({
      data: [
        {
          id: "e1",
          userId: "u1",
          createdByUserId: "u1",
          fullName: "Mohan Rao",
          dateOfBirth: null,
          gender: null,
          phone: null,
          preferredLanguage: "en",
          address: null,
          accessRole: "ELDER",
          permissionLevel: "OWNER",
          permissions: ["VIEW_PROFILE", "EDIT_PROFILE", "MANAGE_FAMILY", "MANAGE_CARE"],
          createdAt: "2026-12-15T00:00:00Z",
          updatedAt: "2026-12-15T00:00:00Z",
        },
      ],
    });
    mockGetElderRelationships.mockResolvedValue({
      data: { elderId: "e1", familyMemberships: [], caretakerAssignments: [], invitations: [] },
    });
    mockListConsents.mockResolvedValue({ data: [] });

    const { unmount } = render(
      <LanguageProvider>
        <ElderDashboard />
      </LanguageProvider>
    );
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /Welcome, Mohan Rao/i })).toBeInTheDocument();
      expect(screen.getByText("Active Consent Records")).toBeInTheDocument();
    });
    unmount();

    const fam = render(
      <LanguageProvider>
        <FamilyDashboard />
      </LanguageProvider>
    );
    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: "Family Coordination Workspace" })
      ).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "Connected Elders" })).toBeInTheDocument();
    });
    fam.unmount();

    render(
      <LanguageProvider>
        <CaretakerDashboard />
      </LanguageProvider>
    );
    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: "Caretaker Assignment Workspace" })
      ).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "Assigned Elders" })).toBeInTheDocument();
    });
  });

  it("never references SUPABASE_SERVICE_ROLE_KEY in frontend source files", () => {
    const srcRoot = path.resolve(__dirname, "../src");
    const walk = (dir: string): string[] =>
      fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = path.join(dir, entry.name);
        return entry.isDirectory() ? walk(full) : [full];
      });

    for (const file of walk(srcRoot)) {
      const content = fs.readFileSync(file, "utf-8");
      expect(content).not.toContain("SUPABASE_SERVICE_ROLE_KEY");
      expect(content).not.toContain("SUPABASE_JWT_SECRET");
    }
  });
});
