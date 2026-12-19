import type { CareTask } from "@careos-saathi/shared-types";
import {
  DEMO_CARETAKER_USER_ID,
  DEMO_ELDER_USER_ID,
  DEMO_FAMILY_USER_ID,
  DEMO_ISOLATED_ELDER_USER_ID,
} from "@/demo/auth/demo-users";
import { DEMO_ELDER_MOHAN_ID, DEMO_ELDER_SAVITA_ID } from "@/demo/data/elders";
import { isoDateTimeOffset } from "@/demo/data/seed-helpers";
import type { DemoCareNote } from "@/demo/types/demo-types";

export function createSeedCareTasks(seededAt: string): {
  careTasks: CareTask[];
  careNotes: DemoCareNote[];
} {
  const careTasks: CareTask[] = [
    {
      id: "task-demo-bp-reading",
      elderId: DEMO_ELDER_SAVITA_ID,
      title: "Morning blood pressure & pulse check",
      description: "Record systolic/diastolic reading 20 minutes after breakfast.",
      category: "VITALS_CHECK",
      dueAt: isoDateTimeOffset(0, 10, 0),
      timezone: "Asia/Kolkata",
      assignedToUserId: DEMO_CARETAKER_USER_ID,
      priority: "HIGH",
      status: "PENDING",
      createdByUserId: DEMO_FAMILY_USER_ID,
      completedByUserId: null,
      completedAt: null,
      createdAt: seededAt,
      updatedAt: seededAt,
    },
    {
      id: "task-demo-pharmacy-refill",
      elderId: DEMO_ELDER_SAVITA_ID,
      title: "Collect Amlodipine 30-day refill pack",
      description: "Pick up sealed strip from Noble Medicals, Paud Road.",
      category: "PHARMACY",
      dueAt: isoDateTimeOffset(1, 18, 0),
      timezone: "Asia/Kolkata",
      assignedToUserId: DEMO_CARETAKER_USER_ID,
      priority: "NORMAL",
      status: "IN_PROGRESS",
      createdByUserId: DEMO_FAMILY_USER_ID,
      completedByUserId: null,
      completedAt: null,
      createdAt: seededAt,
      updatedAt: seededAt,
    },
    {
      id: "task-demo-aadhaar-link",
      elderId: DEMO_ELDER_SAVITA_ID,
      title: "Verify bank passbook copy for Shravanbal Pension application",
      description: "Confirm IFSC code matches NPCI Aadhaar mapper slip.",
      category: "DOCUMENTATION",
      dueAt: isoDateTimeOffset(3, 15, 0),
      timezone: "Asia/Kolkata",
      assignedToUserId: DEMO_FAMILY_USER_ID,
      priority: "HIGH",
      status: "PENDING",
      createdByUserId: DEMO_ELDER_USER_ID,
      completedByUserId: null,
      completedAt: null,
      createdAt: seededAt,
      updatedAt: seededAt,
    },
    {
      id: "task-demo-mohan-isolated",
      elderId: DEMO_ELDER_MOHAN_ID,
      title: "Nagpur physio exercise session",
      description: "Isolated elder care task",
      category: "DAILY_CARE",
      dueAt: isoDateTimeOffset(1, 9, 0),
      timezone: "Asia/Kolkata",
      assignedToUserId: DEMO_ISOLATED_ELDER_USER_ID,
      priority: "NORMAL",
      status: "PENDING",
      createdByUserId: DEMO_ISOLATED_ELDER_USER_ID,
      completedByUserId: null,
      completedAt: null,
      createdAt: seededAt,
      updatedAt: seededAt,
    },
  ];

  const careNotes: DemoCareNote[] = [
    {
      id: "cnote-demo-1",
      elderId: DEMO_ELDER_SAVITA_ID,
      authorUserId: DEMO_CARETAKER_USER_ID,
      authorName: "Meera Patil",
      content:
        "Morning walk completed in Kamala Nehru Park for 20 minutes. Appetite and hydration good.",
      createdAt: isoDateTimeOffset(-1, 9, 30),
    },
    {
      id: "cnote-demo-2",
      elderId: DEMO_ELDER_SAVITA_ID,
      authorUserId: DEMO_FAMILY_USER_ID,
      authorName: "Rahul Kulkarni",
      content: "Booked Ruby Hall Clinic cab pickup for Tuesday morning appointment.",
      createdAt: isoDateTimeOffset(-1, 19, 15),
    },
  ];

  return { careTasks, careNotes };
}
