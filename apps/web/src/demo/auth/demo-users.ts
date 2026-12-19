import type { DemoRole, DemoUser } from "@/demo/types/demo-types";

export const DEMO_ELDER_USER_ID = "00000000-0000-4000-8000-000000000101";
export const DEMO_FAMILY_USER_ID = "00000000-0000-4000-8000-000000000102";
export const DEMO_CARETAKER_USER_ID = "00000000-0000-4000-8000-000000000103";
export const DEMO_ADMIN_USER_ID = "00000000-0000-4000-8000-000000000104";

// Additional synthetic users used for multi-elder isolation and admin user directory views.
export const DEMO_ISOLATED_ELDER_USER_ID = "00000000-0000-4000-8000-000000000201";
export const DEMO_ISOLATED_FAMILY_USER_ID = "00000000-0000-4000-8000-000000000202";
export const DEMO_PENDING_FAMILY_USER_ID = "00000000-0000-4000-8000-000000000203";

export const DEMO_USERS: readonly DemoUser[] = [
  {
    id: DEMO_ELDER_USER_ID,
    role: "ELDER",
    roles: ["ELDER"],
    displayName: "Savita Kulkarni",
    email: "savita.kulkarni@demo.careos.local",
    phone: "+91 98200 11001",
    preferredLanguage: "en",
    locationLabel: "Kothrud, Pune, Maharashtra",
    shortDescription:
      "Review daily medications, upcoming doctor appointments, Aadhaar & pension documents, scheme eligibility, and voice support.",
    dashboardPath: "/dashboard/elder",
    isDemoUser: true,
  },
  {
    id: DEMO_FAMILY_USER_ID,
    role: "FAMILY",
    roles: ["FAMILY"],
    displayName: "Rahul Kulkarni",
    email: "rahul.kulkarni@demo.careos.local",
    phone: "+91 98200 11002",
    preferredLanguage: "en",
    locationLabel: "Andheri West, Mumbai, Maharashtra",
    shortDescription:
      "Monitor linked elder adherence, assign care tasks, approve family requests, inspect uploaded records, and track benefit applications.",
    dashboardPath: "/dashboard/family",
    isDemoUser: true,
  },
  {
    id: DEMO_CARETAKER_USER_ID,
    role: "CARETAKER",
    roles: ["CARETAKER"],
    displayName: "Meera Patil",
    email: "meera.patil@demo.careos.local",
    phone: "+91 98200 11003",
    preferredLanguage: "en",
    locationLabel: "Shivajinagar, Pune, Maharashtra",
    shortDescription:
      "Follow assigned elders' daily schedules, mark medicines taken or skipped, complete assigned tasks, and record daily care notes.",
    dashboardPath: "/dashboard/caretaker",
    isDemoUser: true,
  },
  {
    id: DEMO_ADMIN_USER_ID,
    role: "ADMIN",
    roles: ["ADMIN"],
    displayName: "Demo Administrator",
    email: "admin.demo@demo.careos.local",
    phone: "+91 98200 11004",
    preferredLanguage: "en",
    locationLabel: "Platform Operations (Simulated)",
    shortDescription:
      "Browse synthetic accounts, manage government schemes, review demo applications, inspect documents, notifications, and audit analytics.",
    dashboardPath: "/admin",
    isDemoUser: true,
  },
] as const;

export function getDemoUserByRole(role: DemoRole): DemoUser {
  return DEMO_USERS.find((user) => user.role === role) ?? DEMO_USERS[0]!;
}

export function findDemoUser(roleOrId: string): DemoUser {
  return (
    DEMO_USERS.find((user) => user.id === roleOrId || user.role === roleOrId) ?? DEMO_USERS[0]!
  );
}
