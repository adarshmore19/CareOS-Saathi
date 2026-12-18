import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MedicationsWorkspace } from "@/components/care/medications-workspace";
import { MyCareWorkspace } from "@/components/care/my-care-workspace";
import { CaretakerDashboard } from "@/components/dashboard/caretaker-dashboard";
import { ElderDashboard } from "@/components/dashboard/elder-dashboard";
import { FamilyDashboard } from "@/components/dashboard/family-dashboard";
import { LanguageProvider, useLanguage } from "@/lib/i18n/language-context";

const replaceMock = vi.fn();
const pushMock = vi.fn();
const refreshMock = vi.fn();
const getSessionMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, replace: replaceMock, refresh: refreshMock }),
  usePathname: () => "/medications",
}));

vi.mock("@/lib/supabase/client", () => ({
  createSupabaseBrowserClient: () => ({
    auth: {
      getSession: (...args: unknown[]) => getSessionMock(...args),
    },
  }),
}));

const mockGetMyProfile = vi.fn();
const mockListElders = vi.fn();
const mockGetElderRelationships = vi.fn();
const mockListConsents = vi.fn();

vi.mock("@/services/identity.service", () => ({
  identityService: {
    getMyProfile: (...args: unknown[]) => mockGetMyProfile(...args),
    listElders: (...args: unknown[]) => mockListElders(...args),
    getElderRelationships: (...args: unknown[]) => mockGetElderRelationships(...args),
    listConsents: (...args: unknown[]) => mockListConsents(...args),
  },
}));

const mockGetOverview = vi.fn();
const mockListMedications = vi.fn();
const mockCreateMedication = vi.fn();
const mockUpdateMedication = vi.fn();
const mockPauseMedication = vi.fn();
const mockListSchedules = vi.fn();
const mockRecordMedicationLog = vi.fn();
const mockListMedicationLogs = vi.fn();
const mockListAppointments = vi.fn();
const mockCreateAppointment = vi.fn();
const mockCancelAppointment = vi.fn();
const mockListFollowups = vi.fn();
const mockListCareTasks = vi.fn();
const mockCreateCareTask = vi.fn();
const mockListReminders = vi.fn();
const mockListNotifications = vi.fn();
const mockGetUnreadCount = vi.fn();
const mockMarkNotificationRead = vi.fn();

vi.mock("@/services/care.service", () => ({
  careService: {
    getOverview: (...args: unknown[]) => mockGetOverview(...args),
    listMedications: (...args: unknown[]) => mockListMedications(...args),
    createMedication: (...args: unknown[]) => mockCreateMedication(...args),
    updateMedication: (...args: unknown[]) => mockUpdateMedication(...args),
    pauseMedication: (...args: unknown[]) => mockPauseMedication(...args),
    resumeMedication: vi.fn(),
    listSchedules: (...args: unknown[]) => mockListSchedules(...args),
    createSchedule: vi.fn(),
    deactivateSchedule: vi.fn(),
    listMedicationLogs: (...args: unknown[]) => mockListMedicationLogs(...args),
    recordMedicationLog: (...args: unknown[]) => mockRecordMedicationLog(...args),
    updateMedicationLog: vi.fn(),
    listAppointments: (...args: unknown[]) => mockListAppointments(...args),
    createAppointment: (...args: unknown[]) => mockCreateAppointment(...args),
    updateAppointment: vi.fn(),
    cancelAppointment: (...args: unknown[]) => mockCancelAppointment(...args),
    completeAppointment: vi.fn(),
    listFollowups: (...args: unknown[]) => mockListFollowups(...args),
    createFollowup: vi.fn(),
    completeFollowup: vi.fn(),
    cancelFollowup: vi.fn(),
    listCareTasks: (...args: unknown[]) => mockListCareTasks(...args),
    createCareTask: (...args: unknown[]) => mockCreateCareTask(...args),
    assignCareTask: vi.fn(),
    changeCareTaskStatus: vi.fn(),
    completeCareTask: vi.fn(),
    listReminders: (...args: unknown[]) => mockListReminders(...args),
    syncReminders: vi.fn(),
    listNotifications: (...args: unknown[]) => mockListNotifications(...args),
    getUnreadCount: (...args: unknown[]) => mockGetUnreadCount(...args),
    markNotificationRead: (...args: unknown[]) => mockMarkNotificationRead(...args),
    markAllNotificationsRead: vi.fn(),
  },
}));

const SAMPLE_ELDER = {
  id: "e1",
  userId: "u-elder",
  createdByUserId: "u-elder",
  fullName: "Asha Kulkarni",
  dateOfBirth: null,
  gender: null,
  phone: null,
  preferredLanguage: "en" as const,
  address: null,
  accessRole: "ELDER" as const,
  permissionLevel: "OWNER",
  permissions: ["VIEW_PROFILE", "EDIT_PROFILE", "VIEW_CARE", "MANAGE_CARE", "MANAGE_FAMILY"],
  createdAt: "2026-12-16T00:00:00Z",
  updatedAt: "2026-12-16T00:00:00Z",
};

describe("Phase 2 Care Workflows, Dashboards, and Localization", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    if (typeof window.localStorage?.clear === "function") {
      window.localStorage.clear();
    }
    getSessionMock.mockResolvedValue({
      data: { session: { access_token: "jwt-phase2", user: { user_metadata: {} } } },
    });

    mockGetMyProfile.mockResolvedValue({
      data: {
        id: "u-elder",
        fullName: "Asha Kulkarni",
        email: "asha@example.com",
        phone: null,
        preferredLanguage: "en",
        avatarUrl: null,
        onboardingCompleted: true,
        roles: ["ELDER"],
        createdAt: "2026-12-16T00:00:00Z",
        updatedAt: "2026-12-16T00:00:00Z",
      },
    });
    mockListElders.mockResolvedValue({ data: [SAMPLE_ELDER] });
    mockGetElderRelationships.mockResolvedValue({
      data: {
        elderId: "e1",
        familyMemberships: [
          {
            id: "fm1",
            elderId: "e1",
            familyUserId: "u-fam",
            familyFullName: "Priya Family",
            familyEmail: "priya@example.com",
            relationship: "daughter",
            permissionLevel: "CARE_MANAGER",
            status: "ACTIVE",
            createdAt: "2026-12-16T00:00:00Z",
            updatedAt: "2026-12-16T00:00:00Z",
          },
        ],
        caretakerAssignments: [
          {
            id: "ca1",
            elderId: "e1",
            caretakerUserId: "u-care",
            caretakerFullName: "Ramesh Care",
            caretakerEmail: "ramesh@example.com",
            permissionLevel: "CARE_ASSISTANT",
            status: "ACTIVE",
            assignedAt: "2026-12-16T00:00:00Z",
            revokedAt: null,
          },
        ],
        invitations: [],
      },
    });
    mockListConsents.mockResolvedValue({ data: [] });

    mockGetOverview.mockResolvedValue({
      data: {
        elderId: "e1",
        activeMedicationsCount: 1,
        todayOccurrences: [
          {
            scheduleId: "s1",
            medicationId: "m1",
            medicationName: "Metformin",
            dosage: "500",
            dosageUnit: "mg",
            timezone: "Asia/Kolkata",
            scheduledFor: "2026-12-16T08:00:00Z",
            log: null,
          },
        ],
        missedRecordings: [
          {
            id: "log-missed",
            elderId: "e1",
            medicationId: "m1",
            scheduleId: "s1",
            scheduledFor: "2026-12-15T08:00:00Z",
            recordedAt: "2026-12-15T09:15:00Z",
            status: "MISSED",
            recordedByUserId: null,
            isAutoDetected: true,
            notes: "No dose has been recorded for this scheduled time.",
            createdAt: "2026-12-15T09:15:00Z",
          },
        ],
        upcomingAppointments: [
          {
            id: "a1",
            elderId: "e1",
            title: "Annual Health Check",
            doctorName: "Dr. Deshmukh",
            hospitalOrClinic: "City Clinic",
            appointmentType: "CHECKUP",
            scheduledAt: "2026-12-18T10:00:00Z",
            timezone: "Asia/Kolkata",
            location: "OPD 2",
            notes: null,
            status: "SCHEDULED",
            createdByUserId: "u-elder",
            createdAt: "2026-12-16T00:00:00Z",
            updatedAt: "2026-12-16T00:00:00Z",
          },
        ],
        pendingFollowups: [],
        pendingTasks: [
          {
            id: "t1",
            elderId: "e1",
            title: "Morning walk assistance",
            description: null,
            category: "MOBILITY",
            dueAt: "2026-12-16T10:00:00Z",
            timezone: "Asia/Kolkata",
            assignedToUserId: "u-care",
            priority: "HIGH",
            status: "PENDING",
            createdByUserId: "u-elder",
            completedByUserId: null,
            completedAt: null,
            createdAt: "2026-12-16T00:00:00Z",
            updatedAt: "2026-12-16T00:00:00Z",
          },
        ],
        upcomingReminders: [],
      },
    });
    mockListMedications.mockResolvedValue({
      data: {
        items: [
          {
            id: "m1",
            elderId: "e1",
            name: "Metformin",
            description: null,
            dosage: "500",
            dosageUnit: "mg",
            instructions: "Take after morning meal",
            prescribedBy: "Dr. Joshi",
            startDate: "2026-12-01",
            endDate: null,
            status: "ACTIVE",
            createdByUserId: "u-elder",
            createdAt: "2026-12-16T00:00:00Z",
            updatedAt: "2026-12-16T00:00:00Z",
          },
        ],
        total: 1,
        limit: 50,
        offset: 0,
      },
    });
    mockListSchedules.mockResolvedValue({
      data: { items: [], total: 0, limit: 100, offset: 0 },
    });
    mockListMedicationLogs.mockResolvedValue({
      data: { items: [], total: 0, limit: 50, offset: 0 },
    });
    mockListAppointments.mockResolvedValue({
      data: {
        items: [
          {
            id: "a1",
            elderId: "e1",
            title: "Annual Health Check",
            doctorName: "Dr. Deshmukh",
            hospitalOrClinic: "City Clinic",
            appointmentType: "CHECKUP",
            scheduledAt: "2026-12-18T10:00:00Z",
            timezone: "Asia/Kolkata",
            location: "OPD 2",
            notes: null,
            status: "SCHEDULED",
            createdByUserId: "u-elder",
            createdAt: "2026-12-16T00:00:00Z",
            updatedAt: "2026-12-16T00:00:00Z",
          },
        ],
        total: 1,
        limit: 50,
        offset: 0,
      },
    });
    mockListFollowups.mockResolvedValue({ data: { items: [], total: 0, limit: 50, offset: 0 } });
    mockListCareTasks.mockResolvedValue({ data: { items: [], total: 0, limit: 50, offset: 0 } });
    mockListReminders.mockResolvedValue({ data: { items: [], total: 0, limit: 50, offset: 0 } });
    mockListNotifications.mockResolvedValue({
      data: {
        items: [
          {
            id: "n1",
            recipientUserId: "u-elder",
            elderId: "e1",
            notificationType: "CARE_REMINDER",
            title: "Care reminder",
            body: "A care reminder needs attention.",
            relatedResourceType: "appointment",
            relatedResourceId: "a1",
            readAt: null,
            createdAt: "2026-12-16T07:00:00Z",
          },
        ],
        total: 1,
        limit: 50,
        offset: 0,
      },
    });
    mockGetUnreadCount.mockResolvedValue({ data: { unreadCount: 1 } });
  });

  it("supports medication creation, taken logging, and confirmation-gated pause", async () => {
    mockCreateMedication.mockResolvedValueOnce({ data: { id: "m2" } });
    mockRecordMedicationLog.mockResolvedValueOnce({ data: { id: "l1" } });
    mockPauseMedication.mockResolvedValueOnce({ data: { id: "m1", status: "PAUSED" } });

    render(
      <LanguageProvider>
        <MedicationsWorkspace />
      </LanguageProvider>
    );

    await waitFor(() => {
      expect(screen.getByText(/Metformin — 500 mg/)).toBeInTheDocument();
    });

    // Log dose as taken
    fireEvent.click(screen.getByRole("button", { name: /Mark as taken/i }));
    await waitFor(() => {
      expect(mockRecordMedicationLog).toHaveBeenCalledWith(
        "e1",
        expect.objectContaining({ medicationId: "m1", scheduleId: "s1", status: "TAKEN" }),
        "jwt-phase2"
      );
    });

    // Confirmation prompt before pausing
    fireEvent.click(screen.getByRole("button", { name: /^Pause$/i }));
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Confirm$/i }));
    await waitFor(() => {
      expect(mockPauseMedication).toHaveBeenCalledWith("e1", "m1", "jwt-phase2");
    });

    // Create medication
    fireEvent.change(screen.getAllByLabelText("Medication name")[0]!, {
      target: { value: "Calcium" },
    });
    fireEvent.change(screen.getByLabelText("Dosage (as entered)"), { target: { value: "250" } });
    fireEvent.click(screen.getByRole("button", { name: /Save medication/i }));
    await waitFor(() => {
      expect(mockCreateMedication).toHaveBeenCalledWith(
        "e1",
        expect.objectContaining({ name: "Calcium", dosage: "250" }),
        "jwt-phase2"
      );
    });
  });

  it("supports appointment cancellation confirmation, task assignment, and notification read state", async () => {
    mockCancelAppointment.mockResolvedValueOnce({ data: { id: "a1", status: "CANCELLED" } });
    mockCreateCareTask.mockResolvedValueOnce({ data: { id: "t2" } });
    mockMarkNotificationRead.mockResolvedValueOnce({ data: { id: "n1", readAt: "now" } });

    render(
      <LanguageProvider>
        <MyCareWorkspace />
      </LanguageProvider>
    );

    await waitFor(() => {
      expect(screen.getByText("Annual Health Check")).toBeInTheDocument();
    });

    // Cancel appointment requires confirmation
    fireEvent.click(screen.getByRole("button", { name: /Cancel appointment/i }));
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Confirm$/i }));
    await waitFor(() => {
      expect(mockCancelAppointment).toHaveBeenCalledWith("e1", "a1", "jwt-phase2");
    });

    // Create and assign task to care-circle member
    fireEvent.click(screen.getByRole("tab", { name: /Care Tasks/i }));
    fireEvent.change(screen.getByLabelText("Task title"), { target: { value: "Check BP log" } });
    fireEvent.change(screen.getByLabelText("Assign to care circle member"), {
      target: { value: "u-care" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Create task/i }));
    await waitFor(() => {
      expect(mockCreateCareTask).toHaveBeenCalledWith(
        "e1",
        expect.objectContaining({ title: "Check BP log", assignedToUserId: "u-care" }),
        "jwt-phase2"
      );
    });

    // Mark notification read
    fireEvent.click(screen.getByRole("tab", { name: /Reminders/i }));
    await waitFor(() => {
      expect(screen.getByText("A care reminder needs attention.")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: /Mark as read/i }));
    await waitFor(() => {
      expect(mockMarkNotificationRead).toHaveBeenCalledWith("n1", "jwt-phase2");
    });
  });

  it("renders Elder, Family, and Caretaker dashboards cleanly without exposing family admin controls to caretakers", async () => {
    const elderRender = render(
      <LanguageProvider>
        <ElderDashboard />
      </LanguageProvider>
    );
    await waitFor(() => {
      expect(screen.getByText(/Today's Care Overview/i)).toBeInTheDocument();
    });
    elderRender.unmount();

    const familyRender = render(
      <LanguageProvider>
        <FamilyDashboard />
      </LanguageProvider>
    );
    await waitFor(() => {
      expect(
        screen.getByText("No dose has been recorded for this scheduled time.")
      ).toBeInTheDocument();
    });
    familyRender.unmount();

    render(
      <LanguageProvider>
        <CaretakerDashboard />
      </LanguageProvider>
    );
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Assigned Care Tasks" })).toBeInTheDocument();
      expect(screen.queryByText("Family & Caretaker Circle")).not.toBeInTheDocument();
    });
  });

  it("localizes care management headings cleanly across Hindi and Marathi", async () => {
    function SwitcherHarness() {
      const { setLanguage } = useLanguage();
      return (
        <div>
          <button type="button" onClick={() => setLanguage("hi")}>
            HI
          </button>
          <button type="button" onClick={() => setLanguage("mr")}>
            MR
          </button>
          <MedicationsWorkspace />
        </div>
      );
    }

    render(
      <LanguageProvider>
        <SwitcherHarness />
      </LanguageProvider>
    );

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Medications & Schedules" })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "HI" }));
    expect(screen.getByRole("heading", { name: "दवाइयाँ और समय-सारणी" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "MR" }));
    expect(screen.getByRole("heading", { name: "औषधे आणि वेळापत्रक" })).toBeInTheDocument();
  });
});
