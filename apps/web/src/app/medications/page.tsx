import type { Metadata } from "next";
import { MedicationsWorkspace } from "@/components/care/medications-workspace";
import { AppShell } from "@/components/layout/app-shell";

export const metadata: Metadata = { title: "Medications" };

export default function MedicationsPage() {
  return (
    <AppShell>
      <MedicationsWorkspace />
    </AppShell>
  );
}
