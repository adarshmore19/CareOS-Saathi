import type { Metadata } from "next";
import { SectionPlaceholder } from "@/components/dashboard/section-placeholder";
import { AppShell } from "@/components/layout/app-shell";

export const metadata: Metadata = { title: "Care Circle Info" };

export default function FamilyPage() {
  return (
    <AppShell>
      <SectionPlaceholder
        sectionId="family"
        title="Care Circle Info"
        description="Coordinate care responsibilities across elders, family members, and caretakers."
        plannedPhase="Phase 1–2"
        scopeSummary="Use the Elder, Family, and Caretaker dashboards for live Phase 1 invitations and relationship management; shared care timelines arrive in Phase 2."
      />
    </AppShell>
  );
}
