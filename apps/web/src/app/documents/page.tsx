import type { Metadata } from "next";
import { SectionPlaceholder } from "@/components/dashboard/section-placeholder";
import { AppShell } from "@/components/layout/app-shell";

export const metadata: Metadata = { title: "Documents" };

export default function DocumentsPage() {
  return (
    <AppShell>
      <SectionPlaceholder
        sectionId="documents"
        title="Documents"
        description="Identity, income, disability, and medical document vault."
        plannedPhase="Phase 2"
        scopeSummary="Will provide encrypted upload and verification workflows using private Supabase Storage buckets and signed URLs."
      />
    </AppShell>
  );
}
