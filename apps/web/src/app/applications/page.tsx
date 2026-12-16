import type { Metadata } from "next";
import { SectionPlaceholder } from "@/components/dashboard/section-placeholder";
import { AppShell } from "@/components/layout/app-shell";

export const metadata: Metadata = { title: "Applications" };

export default function ApplicationsPage() {
  return (
    <AppShell>
      <SectionPlaceholder
        sectionId="applications"
        title="Applications"
        description="Track benefit submissions, document gaps, and renewal deadlines."
        plannedPhase="Phase 3"
        scopeSummary="Will track benefit applications from draft preparation through submission, verification milestones, and annual renewals."
      />
    </AppShell>
  );
}
