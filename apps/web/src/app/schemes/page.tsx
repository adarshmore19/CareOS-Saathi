import type { Metadata } from "next";
import { SectionPlaceholder } from "@/components/dashboard/section-placeholder";
import { AppShell } from "@/components/layout/app-shell";

export const metadata: Metadata = { title: "Government Schemes" };

export default function SchemesPage() {
  return (
    <AppShell>
      <SectionPlaceholder
        sectionId="schemes"
        title="Government Schemes"
        description="Discover central and state elderly welfare programs with clear eligibility criteria."
        plannedPhase="Phase 3"
        scopeSummary="Will evaluate eligibility rules from verified scheme catalogs, highlight missing documents, and explain criteria in Marathi, Hindi, and English."
      />
    </AppShell>
  );
}
