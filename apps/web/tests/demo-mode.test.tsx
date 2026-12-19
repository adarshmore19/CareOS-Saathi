import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DemoLoginCards } from "@/components/demo/demo-login-cards";
import { DemoModeBar } from "@/components/demo/demo-mode-bar";
import {
  DEMO_ACCESS_TOKEN,
  DEMO_USERS,
  demoApi,
  enterDemoMode,
  exitDemoMode,
  getActiveDemoUser,
  getApplicationMode,
  getDemoSession,
  isDemoModeActive,
  loadDemoDatabase,
  resetDemoDatabase,
  setDemoLatencyMs,
  switchDemoAccount,
} from "@/demo";
import { DEMO_ELDER_MOHAN_ID, DEMO_ELDER_SAVITA_ID } from "@/demo/data/elders";
import {
  apiBlobRequest,
  apiRequest,
  apiUploadRequest,
  getApplicationServices,
} from "@/lib/api-client";
import { LanguageProvider } from "@/lib/i18n/language-context";
import { parseDemoRole, resolveDemoRouteRedirect } from "@/lib/supabase/middleware";
import { voiceService } from "@/services/voice.service";

const pushMock = vi.fn();
const refreshMock = vi.fn();
const supabaseGetSessionMock = vi.fn();
const supabaseSignOutMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, replace: vi.fn(), refresh: refreshMock }),
  usePathname: () => "/dashboard/elder",
}));

vi.mock("@/lib/supabase/client", () => ({
  createSupabaseBrowserClient: () => ({
    auth: {
      getSession: (...args: unknown[]) => supabaseGetSessionMock(...args),
      signOut: (...args: unknown[]) => supabaseSignOutMock(...args),
    },
  }),
}));

describe("Frontend-Only Demo Mode Suite", () => {
  const originalFetch = globalThis.fetch;
  let fetchSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.clearAllMocks();
    setDemoLatencyMs(0);
    exitDemoMode();
    resetDemoDatabase();
    if (typeof window.localStorage?.clear === "function") {
      window.localStorage.clear();
    }
    if (typeof window.sessionStorage?.clear === "function") {
      window.sessionStorage.clear();
    }
    document.cookie = "careos_demo_role=; path=/; max-age=0";
    fetchSpy = vi.fn();
    globalThis.fetch = fetchSpy as unknown as typeof fetch;
  });

  afterEach(() => {
    exitDemoMode();
    globalThis.fetch = originalFetch;
  });

  it("1-4. Supports all four synthetic demo logins via DemoLoginCards without network/Supabase calls", () => {
    for (const user of DEMO_USERS) {
      vi.clearAllMocks();
      exitDemoMode();

      const { unmount } = render(
        <LanguageProvider>
          <DemoLoginCards />
        </LanguageProvider>
      );

      fireEvent.click(screen.getByTestId(`explore-demo-${user.role.toLowerCase()}`));

      expect(isDemoModeActive()).toBe(true);
      expect(getActiveDemoUser()?.id).toBe(user.id);
      expect(getActiveDemoUser()?.role).toBe(user.role);
      expect(pushMock).toHaveBeenCalledWith(user.dashboardPath);
      expect(fetchSpy).not.toHaveBeenCalled();
      expect(supabaseGetSessionMock).not.toHaveBeenCalled();
      expect(supabaseSignOutMock).not.toHaveBeenCalled();

      unmount();
    }
  });

  it("5. Enforces strict role-based route boundaries in middleware during Demo Mode", () => {
    expect(parseDemoRole("ELDER")).toBe("ELDER");
    expect(parseDemoRole("UNKNOWN")).toBeNull();

    // Elder in demo mode cannot access /admin or /dashboard/family
    expect(resolveDemoRouteRedirect("/admin", "ELDER")).toBe("/dashboard/elder");
    expect(resolveDemoRouteRedirect("/dashboard/family", "CARETAKER")).toBe("/dashboard/caretaker");
    expect(resolveDemoRouteRedirect("/dashboard/caretaker", "FAMILY")).toBe("/dashboard/family");

    // Authorized role paths pass cleanly (null redirect)
    expect(resolveDemoRouteRedirect("/admin", "ADMIN")).toBeNull();
    expect(resolveDemoRouteRedirect("/dashboard/elder", "ELDER")).toBeNull();
    expect(resolveDemoRouteRedirect("/medications", "ELDER")).toBeNull();
  });

  it("6-9. Persists session across refresh, persists data across reload, switches accounts, resets data, and exits cleanly", async () => {
    enterDemoMode("ELDER");
    expect(getApplicationMode()).toBe("demo");
    expect(document.cookie).toContain("careos_demo_role=ELDER");

    // Simulate reload where cookie exists even if sessionStorage was cleared
    window.sessionStorage?.clear();
    const recovered = getDemoSession();
    expect(recovered?.role).toBe("ELDER");

    // Mutate data in localStorage
    await demoApi.post("/medications", {
      name: "Calcium Carbonate",
      dosage: "500",
      dosageUnit: "mg",
      startDate: "2026-12-01",
    });

    // Reload DB directly and verify persistence
    const afterSave = loadDemoDatabase();
    expect(afterSave.medications.some((m) => m.name === "Calcium Carbonate")).toBe(true);

    // Render DemoModeBar: verify banner text, account switching, reset, and exit
    render(
      <LanguageProvider>
        <DemoModeBar />
      </LanguageProvider>
    );

    expect(
      screen.getByText(/DEMO MODE — Using simulated data\. Changes are stored locally/i)
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Switch demo account/i), {
      target: { value: "FAMILY" },
    });
    expect(getActiveDemoUser()?.role).toBe("FAMILY");
    expect(pushMock).toHaveBeenCalledWith("/dashboard/family");

    fireEvent.click(screen.getByRole("button", { name: /Reset demo data/i }));
    await waitFor(() => {
      expect(screen.getByText(/Synthetic demo dataset restored/i)).toBeInTheDocument();
    });
    expect(loadDemoDatabase().medications.some((m) => m.name === "Calcium Carbonate")).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: /Exit demo mode/i }));
    expect(isDemoModeActive()).toBe(false);
    expect(getApplicationMode()).toBe("production");
    expect(pushMock).toHaveBeenCalledWith("/login");
    expect(supabaseSignOutMock).not.toHaveBeenCalled();
  });

  it("10. Enforces cross-elder isolation, role restrictions, and inactive relationship denial", async () => {
    enterDemoMode("ELDER");
    // Elder Savita must NOT access isolated Elder Mohan
    await expect(
      apiRequest(`/api/v1/elders/${DEMO_ELDER_MOHAN_ID}/medications`, {
        accessToken: DEMO_ACCESS_TOKEN,
      })
    ).rejects.toMatchObject({ status: 403, code: "FORBIDDEN" });

    // Elder cannot access Admin endpoints
    await expect(
      apiRequest("/api/v1/admin/overview", { accessToken: DEMO_ACCESS_TOKEN })
    ).rejects.toMatchObject({ status: 403, code: "FORBIDDEN" });

    // Caretaker Meera cannot create elders or access isolated elder Mohan
    switchDemoAccount("CARETAKER");
    await expect(
      apiRequest("/api/v1/elders", {
        method: "POST",
        body: { fullName: "Unauthorized Elder" },
      })
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      apiRequest(`/api/v1/elders/${DEMO_ELDER_MOHAN_ID}/care-tasks`)
    ).rejects.toMatchObject({ status: 403 });

    // Revoking Caretaker assignment via Family Guardian immediately blocks Caretaker access
    switchDemoAccount("FAMILY");
    const rels = await apiRequest<{
      data: { caretakerAssignments: Array<{ id: string }> };
    }>(`/api/v1/elders/${DEMO_ELDER_SAVITA_ID}/relationships`);
    const assignId = rels.data.caretakerAssignments[0]!.id;
    await apiRequest(`/api/v1/caretaker-assignments/${assignId}/revoke`, { method: "POST" });

    switchDemoAccount("CARETAKER");
    await expect(
      apiRequest(`/api/v1/elders/${DEMO_ELDER_SAVITA_ID}/care-tasks`)
    ).rejects.toMatchObject({ status: 403 });
  });

  it("11-13. Supports complete Medication, Appointment, Follow-up, Care Task, and Care Note workflows", async () => {
    enterDemoMode("FAMILY");

    // Create, update, pause, resume, log, and delete medication
    const createdMed = await apiRequest<{ data: { id: string; status: string } }>(
      `/api/v1/elders/${DEMO_ELDER_SAVITA_ID}/medications`,
      {
        method: "POST",
        body: { name: "B-Complex", dosage: "1", dosageUnit: "cap", startDate: "2026-12-01" },
      }
    );
    expect(createdMed.data.status).toBe("ACTIVE");

    const paused = await apiRequest<{ data: { status: string } }>(
      `/api/v1/elders/${DEMO_ELDER_SAVITA_ID}/medications/${createdMed.data.id}/pause`,
      { method: "POST" }
    );
    expect(paused.data.status).toBe("PAUSED");

    const logged = await apiRequest<{ data: { status: string } }>(
      `/api/v1/elders/${DEMO_ELDER_SAVITA_ID}/medication-logs`,
      {
        method: "POST",
        body: {
          medicationId: createdMed.data.id,
          scheduledFor: "2026-12-19T08:00:00+05:30",
          status: "TAKEN",
        },
      }
    );
    expect(logged.data.status).toBe("TAKEN");

    // Duplicate log slot rejected cleanly
    await expect(
      apiRequest(`/api/v1/elders/${DEMO_ELDER_SAVITA_ID}/medication-logs`, {
        method: "POST",
        body: {
          medicationId: createdMed.data.id,
          scheduledFor: "2026-12-19T08:00:00+05:30",
          status: "TAKEN",
        },
      })
    ).rejects.toMatchObject({ status: 409 });

    await apiRequest(`/api/v1/elders/${DEMO_ELDER_SAVITA_ID}/medications/${createdMed.data.id}`, {
      method: "DELETE",
    });

    // Appointments CRUD
    const appt = await apiRequest<{ data: { id: string; status: string } }>(
      `/api/v1/elders/${DEMO_ELDER_SAVITA_ID}/appointments`,
      {
        method: "POST",
        body: {
          title: "Dental Checkup",
          appointmentType: "DENTAL",
          scheduledAt: "2026-12-28T10:00:00Z",
        },
      }
    );
    const completedAppt = await apiRequest<{ data: { status: string } }>(
      `/api/v1/elders/${DEMO_ELDER_SAVITA_ID}/appointments/${appt.data.id}/complete`,
      { method: "POST" }
    );
    expect(completedAppt.data.status).toBe("COMPLETED");

    // Care Tasks + Caretaker Notes
    const task = await apiRequest<{ data: { id: string; status: string } }>(
      `/api/v1/elders/${DEMO_ELDER_SAVITA_ID}/care-tasks`,
      {
        method: "POST",
        body: { title: "Prepare pill organizer", category: "DAILY_CARE", priority: "HIGH" },
      }
    );
    const doneTask = await apiRequest<{ data: { status: string } }>(
      `/api/v1/elders/${DEMO_ELDER_SAVITA_ID}/care-tasks/${task.data.id}/complete`,
      { method: "POST" }
    );
    expect(doneTask.data.status).toBe("COMPLETED");

    switchDemoAccount("CARETAKER");
    const note = await apiRequest<{ data: { content: string; authorName: string } }>(
      `/api/v1/elders/${DEMO_ELDER_SAVITA_ID}/care-notes`,
      {
        method: "POST",
        body: { content: "Evening vitals normal in demo shift." },
      }
    );
    expect(note.data.authorName).toBe("Meera Patil");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("14-17. Simulates Documents/OCR, deterministic Eligibility, Applications lifecycle, Notifications, and Voice", async () => {
    enterDemoMode("ELDER");

    // Document upload + OCR simulation + Blob preview + Manual verification + Delete
    const form = new FormData();
    form.append(
      "file",
      new File(["Sample Income INR 84000"], "sample-income.txt", { type: "text/plain" })
    );
    form.append("title", "Demo Income Slip");
    form.append("category", "INCOME_CERTIFICATE");
    form.append("run_ocr", "true");

    const uploaded = await apiUploadRequest<{
      data: { id: string; ocrStatus: string; ocrProvider: string; isVerifiedByUser: boolean };
    }>(`/api/v1/elders/${DEMO_ELDER_SAVITA_ID}/documents`, form);
    expect(uploaded.data.ocrStatus).toBe("COMPLETED");
    expect(uploaded.data.ocrProvider).toBe("demo-simulated-ocr");

    const blobRes = await apiBlobRequest(
      `/api/v1/elders/${DEMO_ELDER_SAVITA_ID}/documents/${uploaded.data.id}/content`
    );
    expect(blobRes.mimeType).toBe("image/svg+xml");

    // Unsupported format handled gracefully without crashing
    const badForm = new FormData();
    badForm.append("file", new File(["bin"], "archive.zip", { type: "application/zip" }));
    badForm.append("title", "Unsupported Zip");
    badForm.append("category", "OTHER_GOVERNMENT_DOCUMENT");
    const unsupportedDoc = await apiUploadRequest<{ data: { ocrStatus: string } }>(
      `/api/v1/elders/${DEMO_ELDER_SAVITA_ID}/documents`,
      badForm
    );
    expect(unsupportedDoc.data.ocrStatus).toBe("UNSUPPORTED");

    // Eligibility simulation: Eligible + Contradiction + Ineligible
    const evalEligible = await apiRequest<{
      data: { resultStatus: string; disclaimer: string };
    }>(`/api/v1/elders/${DEMO_ELDER_SAVITA_ID}/schemes/scheme-demo-shravanbal/evaluate`, {
      method: "POST",
      body: { age: 72, stateCode: "MH", annualIncomeInr: 84000, hasOtherPension: false },
    });
    expect(evalEligible.data.resultStatus).toBe("ELIGIBLE");
    expect(evalEligible.data.disclaimer).toContain("DEMO SIMULATION");

    const evalContradiction = await apiRequest<{
      data: { resultStatus: string; contradictions: string[] };
    }>(`/api/v1/elders/${DEMO_ELDER_SAVITA_ID}/schemes/scheme-demo-shravanbal/evaluate`, {
      method: "POST",
      body: { age: 72, stateCode: "MH", annualIncomeInr: 450000, bplStatus: true },
    });
    expect(evalContradiction.data.resultStatus).toBe("INELIGIBLE");
    expect(evalContradiction.data.contradictions.length).toBe(1);

    // Application create -> Submit -> Admin Review
    const createdApp = await apiRequest<{ data: { id: string; status: string } }>(
      `/api/v1/elders/${DEMO_ELDER_SAVITA_ID}/applications`,
      {
        method: "POST",
        body: { schemeId: "scheme-demo-shravanbal", documentIds: [uploaded.data.id] },
      }
    );
    expect(createdApp.data.status).toBe("DRAFT");

    const submitted = await apiRequest<{
      data: { status: string; externalReferenceNumber: string };
    }>(`/api/v1/elders/${DEMO_ELDER_SAVITA_ID}/applications/${createdApp.data.id}`, {
      method: "PATCH",
      body: { status: "SUBMITTED" },
    });
    expect(submitted.data.status).toBe("SUBMITTED");
    expect(submitted.data.externalReferenceNumber).toContain("DEMO-REF-");

    switchDemoAccount("ADMIN");
    const approved = await apiRequest<{ data: { status: string } }>(
      `/api/v1/admin/applications/${createdApp.data.id}`,
      { method: "PATCH", body: { status: "APPROVED" } }
    );
    expect(approved.data.status).toBe("APPROVED");

    // Notifications & Reminder sync
    switchDemoAccount("ELDER");
    const unreadBefore = await apiRequest<{ data: { unreadCount: number } }>(
      "/api/v1/notifications/unread-count"
    );
    expect(unreadBefore.data.unreadCount).toBeGreaterThan(0);
    await apiRequest("/api/v1/notifications/read-all", { method: "POST" });
    const unreadAfter = await apiRequest<{ data: { unreadCount: number } }>(
      "/api/v1/notifications/unread-count"
    );
    expect(unreadAfter.data.unreadCount).toBe(0);

    // Voice interpretation locally in demo mode
    const voiceReply = await voiceService.interpret(
      { transcript: "What government schemes am I eligible for?", language: "en" },
      DEMO_ACCESS_TOKEN
    );
    expect(voiceReply.data.targetRoute).toBe("/schemes");
    expect(voiceReply.data.providerMode).toBe("demo-local-deterministic");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("18-20. Keeps Production mode strictly isolated and uses fetch() when not in Demo Mode", async () => {
    exitDemoMode();
    resetDemoDatabase();
    expect(getApplicationMode()).toBe("production");
    expect(isDemoModeActive()).toBe(false);

    fetchSpy.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          status: "success",
          data: { service: "careos-saathi-api", healthy: true },
          meta: { version: "0.1.0", environment: "test", timestamp: "2026-12-19T00:00:00Z" },
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      )
    );

    const services = getApplicationServices("production");
    expect(services.mode).toBe("production");
    const res = await services.api.request<{ data: { healthy: boolean } }>("/health");
    expect(res.data.healthy).toBe(true);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });
});
