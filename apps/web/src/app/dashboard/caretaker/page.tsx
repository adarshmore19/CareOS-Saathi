import type { Metadata } from "next";
import { CaretakerDashboard } from "@/components/dashboard/caretaker-dashboard";
import { AppShell } from "@/components/layout/app-shell";

export const metadata: Metadata = { title: "Caretaker Dashboard" };

export default function CaretakerDashboardPage() {
  return (
    <AppShell>
      <CaretakerDashboard />
    </AppShell>
  );
}
