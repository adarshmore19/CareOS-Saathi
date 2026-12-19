import { createSeedApplications } from "@/demo/data/applications";
import { createSeedAppointments } from "@/demo/data/appointments";
import { createSeedCareTasks } from "@/demo/data/care-tasks";
import { createSeedDocuments } from "@/demo/data/documents";
import { createSeedElders } from "@/demo/data/elders";
import { createSeedMedications } from "@/demo/data/medications";
import { createSeedNotifications } from "@/demo/data/notifications";
import { createSeedSchemes } from "@/demo/data/schemes";
import { demoNowIso } from "@/demo/data/seed-helpers";
import { createSeedUsers } from "@/demo/data/users";
import type { DemoDatabaseState } from "@/demo/types/demo-types";

export const DEMO_DB_STORAGE_KEY = "careos_saathi_demo_db_v1";
export const DEMO_DATA_RESET_EVENT = "careos:demo-data-reset";
const DEMO_DB_VERSION = 1;

// In-memory backup store if window.localStorage is unavailable (e.g., SSR/restricted sandbox).
let memoryDbFallback: string | null = null;

export function createInitialDemoDatabase(): DemoDatabaseState {
  const seededAt = demoNowIso();
  const users = createSeedUsers(seededAt);
  const { elders, familyMemberships, caretakerAssignments, consents, invitations } =
    createSeedElders(seededAt);
  const { medications, medicationSchedules, medicationLogs } = createSeedMedications(seededAt);
  const { appointments, followups } = createSeedAppointments(seededAt);
  const { careTasks, careNotes } = createSeedCareTasks(seededAt);
  const { documents, documentContentById } = createSeedDocuments(seededAt);
  const schemes = createSeedSchemes(seededAt);
  const { savedSchemesByUser, eligibilityEvaluations, applications } =
    createSeedApplications(seededAt);
  const { reminders, notificationsByUser, notificationPreferencesByUser, auditLogs, activityFeed } =
    createSeedNotifications(seededAt);

  return {
    version: DEMO_DB_VERSION,
    seededAt,
    users,
    elders,
    familyMemberships,
    caretakerAssignments,
    consents,
    invitations,
    medications,
    medicationSchedules,
    medicationLogs,
    appointments,
    followups,
    careTasks,
    careNotes,
    reminders,
    notificationsByUser,
    notificationPreferencesByUser,
    documents,
    documentContentById,
    schemes,
    savedSchemesByUser,
    eligibilityEvaluations,
    applications,
    auditLogs,
    activityFeed,
  };
}

function readRawStore(): string | null {
  if (typeof window !== "undefined") {
    try {
      const value = window.localStorage?.getItem(DEMO_DB_STORAGE_KEY);
      if (value) return value;
    } catch {
      // Fall back to in-memory copy.
    }
  }
  return memoryDbFallback;
}

function writeRawStore(serialized: string): void {
  memoryDbFallback = serialized;
  if (typeof window !== "undefined") {
    try {
      window.localStorage?.setItem(DEMO_DB_STORAGE_KEY, serialized);
    } catch {
      // Ignore storage quota exceptions cleanly.
    }
  }
}

export function loadDemoDatabase(): DemoDatabaseState {
  const raw = readRawStore();
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as DemoDatabaseState;
      if (parsed && parsed.version === DEMO_DB_VERSION && Array.isArray(parsed.elders)) {
        return parsed;
      }
    } catch {
      // Corrupted demo store: reset cleanly to synthetic seed.
    }
  }
  const fresh = createInitialDemoDatabase();
  saveDemoDatabase(fresh);
  return fresh;
}

export function saveDemoDatabase(state: DemoDatabaseState): void {
  writeRawStore(JSON.stringify(state));
}

export function updateDemoDatabase<T>(mutator: (draft: DemoDatabaseState) => T): T {
  const current = loadDemoDatabase();
  const cloned = JSON.parse(JSON.stringify(current)) as DemoDatabaseState;
  const result = mutator(cloned);
  saveDemoDatabase(cloned);
  return result;
}

export function resetDemoDatabase(): DemoDatabaseState {
  const fresh = createInitialDemoDatabase();
  saveDemoDatabase(fresh);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(DEMO_DATA_RESET_EVENT));
  }
  return fresh;
}
