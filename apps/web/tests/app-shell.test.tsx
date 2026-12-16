import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SystemStatusCard } from "@/components/dashboard/system-status-card";
import { AppShell } from "@/components/layout/app-shell";
import { LanguageProvider } from "@/lib/i18n/language-context";

vi.mock("next/navigation", () => ({
  usePathname: () => "/dashboard",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("@/lib/supabase/client", () => ({
  createSupabaseBrowserClient: () => ({
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session: null } }),
      signOut: vi.fn().mockResolvedValue({}),
    },
  }),
}));

describe("AppShell and SystemStatusCard", () => {
  it("renders Art Nouveau Florido workspace navigation and sign-out control", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          status: "success",
          data: { service: "CareOS Saathi API", healthy: true },
          meta: { version: "0.1.0", environment: "test", timestamp: "2026-12-15T00:00:00Z" },
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      )
    );
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          status: "success",
          data: {
            name: "CareOS Saathi API",
            version: "0.1.0",
            environment: "test",
            supportedLanguages: ["mr", "hi", "en"],
            domains: ["auth", "elders"],
          },
          meta: { version: "0.1.0", environment: "test", timestamp: "2026-12-15T00:00:00Z" },
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      )
    );

    render(
      <LanguageProvider>
        <AppShell>
          <SystemStatusCard />
        </AppShell>
      </LanguageProvider>
    );

    expect(screen.getByRole("navigation", { name: "Primary navigation" })).toBeInTheDocument();

    for (const label of [
      "Overview",
      "Elder Workspace",
      "Family Workspace",
      "Caretaker Workspace",
      "My Care",
      "Medications",
      "Documents",
      "Government Schemes",
      "Applications",
      "Care Circle Info",
    ]) {
      expect(screen.getByRole("link", { name: label })).toBeInTheDocument();
    }

    expect(screen.getByRole("button", { name: /Sign out/i })).toBeInTheDocument();
    expect(screen.getByLabelText("Preferred language")).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("API Connected")).toBeInTheDocument();
    });
  });

  it("shows graceful offline status when backend is unreachable", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("Failed to fetch"));

    render(<SystemStatusCard />);

    await waitFor(() => {
      expect(screen.getByText("API Unreachable")).toBeInTheDocument();
    });
  });
});
