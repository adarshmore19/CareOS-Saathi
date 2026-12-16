import type { Metadata } from "next";
import { SectionPlaceholder } from "@/components/dashboard/section-placeholder";
import { AppShell } from "@/components/layout/app-shell";

export const metadata: Metadata = { title: "My Care" };

export default function MyCarePage() {
  return (
    <AppShell>
      <SectionPlaceholder
        sectionId="my-care"
        title="My Care"
        description="Personalized elderly care plans, follow-up appointments, and daily check-ins."
        plannedPhase="Phase 2"
        scopeSummary="Will host elder care routines, doctor follow-up reminders, and voice-assisted check-in workflows backed by Phase 1 authorization and RLS."
      />
    </AppShell>
  );
}
