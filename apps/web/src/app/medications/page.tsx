import type { Metadata } from "next";
import { SectionPlaceholder } from "@/components/dashboard/section-placeholder";
import { AppShell } from "@/components/layout/app-shell";

export const metadata: Metadata = { title: "Medications" };

export default function MedicationsPage() {
  return (
    <AppShell>
      <SectionPlaceholder
        sectionId="medications"
        title="Medications"
        description="Medicine schedules, refill reminders, and caregiver adherence visibility."
        plannedPhase="Phase 2"
        scopeSummary="Will manage prescription schedules, dosage timings, refill alerts, and multilingual voice reminders."
      />
    </AppShell>
  );
}
