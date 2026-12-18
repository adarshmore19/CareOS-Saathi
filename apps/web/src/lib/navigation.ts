export type NavSectionId =
  | "overview"
  | "elder-dashboard"
  | "family-dashboard"
  | "caretaker-dashboard"
  | "my-care"
  | "medications"
  | "documents"
  | "schemes"
  | "applications"
  | "family"
  | "voice"
  | "profile"
  | "settings"
  | "admin";

export interface NavItem {
  id: NavSectionId;
  labelKey:
    | "overview"
    | "elderWorkspace"
    | "familyWorkspace"
    | "caretakerWorkspace"
    | "myCare"
    | "medications"
    | "documents"
    | "schemes"
    | "applications"
    | "careCircleInfo"
    | "voiceAssistant"
    | "profile"
    | "settings"
    | "admin";
  label: string;
  href: string;
  description: string;
  plannedPhase: string;
}

export const PRIMARY_NAV_ITEMS: readonly NavItem[] = [
  {
    id: "overview",
    labelKey: "overview",
    label: "Overview",
    href: "/dashboard",
    description: "Role workspace router and account summary.",
    plannedPhase: "Active",
  },
  {
    id: "elder-dashboard",
    labelKey: "elderWorkspace",
    label: "Elder Workspace",
    href: "/dashboard/elder",
    description: "Personal profile, care circle, and consent controls.",
    plannedPhase: "Active",
  },
  {
    id: "family-dashboard",
    labelKey: "familyWorkspace",
    label: "Family Workspace",
    href: "/dashboard/family",
    description: "Connected elders, elder profile creation, and invitations.",
    plannedPhase: "Active",
  },
  {
    id: "caretaker-dashboard",
    labelKey: "caretakerWorkspace",
    label: "Caretaker Workspace",
    href: "/dashboard/caretaker",
    description: "Assigned elders and invitation acceptance.",
    plannedPhase: "Active",
  },
  {
    id: "my-care",
    labelKey: "myCare",
    label: "My Care",
    href: "/my-care",
    description: "Elder care plans, daily check-ins, and follow-up schedules.",
    plannedPhase: "Active",
  },
  {
    id: "medications",
    labelKey: "medications",
    label: "Medications",
    href: "/medications",
    description: "Prescription schedules, reminders, and adherence tracking.",
    plannedPhase: "Active",
  },
  {
    id: "documents",
    labelKey: "documents",
    label: "Documents",
    href: "/documents",
    description: "Private document vault with OCR extraction and expiry alerts.",
    plannedPhase: "Active",
  },
  {
    id: "schemes",
    labelKey: "schemes",
    label: "Government Schemes",
    href: "/schemes",
    description: "Verified scheme catalog, comparison, and explainable eligibility checks.",
    plannedPhase: "Active",
  },
  {
    id: "applications",
    labelKey: "applications",
    label: "Applications",
    href: "/applications",
    description: "Guided benefit application workflow, document attachment, and status tracking.",
    plannedPhase: "Active",
  },
  {
    id: "voice",
    labelKey: "voiceAssistant",
    label: "Voice Assistant",
    href: "/voice",
    description: "Multilingual voice commands across Marathi, Hindi, and English.",
    plannedPhase: "Active",
  },
  {
    id: "family",
    labelKey: "careCircleInfo",
    label: "Care Circle Info",
    href: "/family",
    description: "Shared coordination overview across elders, family, and caretakers.",
    plannedPhase: "Active",
  },
  {
    id: "profile",
    labelKey: "profile",
    label: "Profile",
    href: "/profile",
    description: "Account identity, roles, and preferred communication language.",
    plannedPhase: "Active",
  },
  {
    id: "settings",
    labelKey: "settings",
    label: "Settings",
    href: "/settings",
    description: "Reminder preferences, quiet hours, and accessibility controls.",
    plannedPhase: "Active",
  },
  {
    id: "admin",
    labelKey: "admin",
    label: "Admin",
    href: "/admin",
    description: "Restricted scheme governance, system overview, and audit log review.",
    plannedPhase: "Admin",
  },
] as const;

export function isSafeRedirectPath(
  candidate: string | null | undefined,
  fallback = "/dashboard"
): string {
  if (!candidate) return fallback;
  const trimmed = candidate.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("/\\") ||
    trimmed.includes("\\") ||
    trimmed.includes("://") ||
    /[\u0000-\u001F\u007F]/.test(trimmed)
  ) {
    return fallback;
  }
  return trimmed;
}
