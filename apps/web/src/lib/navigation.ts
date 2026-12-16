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
  | "family";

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
    | "careCircleInfo";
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
    plannedPhase: "Phase 1",
  },
  {
    id: "elder-dashboard",
    labelKey: "elderWorkspace",
    label: "Elder Workspace",
    href: "/dashboard/elder",
    description: "Personal profile, care circle, and consent controls.",
    plannedPhase: "Phase 1",
  },
  {
    id: "family-dashboard",
    labelKey: "familyWorkspace",
    label: "Family Workspace",
    href: "/dashboard/family",
    description: "Connected elders, elder profile creation, and invitations.",
    plannedPhase: "Phase 1",
  },
  {
    id: "caretaker-dashboard",
    labelKey: "caretakerWorkspace",
    label: "Caretaker Workspace",
    href: "/dashboard/caretaker",
    description: "Assigned elders and invitation acceptance.",
    plannedPhase: "Phase 1",
  },
  {
    id: "my-care",
    labelKey: "myCare",
    label: "My Care",
    href: "/my-care",
    description: "Elder care plans, daily check-ins, and follow-up schedules.",
    plannedPhase: "Phase 2",
  },
  {
    id: "medications",
    labelKey: "medications",
    label: "Medications",
    href: "/medications",
    description: "Prescription schedules, reminders, and adherence tracking.",
    plannedPhase: "Phase 2",
  },
  {
    id: "documents",
    labelKey: "documents",
    label: "Documents",
    href: "/documents",
    description: "Encrypted storage for identity and supporting benefit records.",
    plannedPhase: "Phase 2",
  },
  {
    id: "schemes",
    labelKey: "schemes",
    label: "Government Schemes",
    href: "/schemes",
    description: "Eligibility rules and missing-document discovery across welfare programs.",
    plannedPhase: "Phase 3",
  },
  {
    id: "applications",
    labelKey: "applications",
    label: "Applications",
    href: "/applications",
    description: "Benefit application submission tracking and renewal alerts.",
    plannedPhase: "Phase 3",
  },
  {
    id: "family",
    labelKey: "careCircleInfo",
    label: "Care Circle Info",
    href: "/family",
    description: "Shared coordination overview across elders, family, and caretakers.",
    plannedPhase: "Phase 1–2",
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
