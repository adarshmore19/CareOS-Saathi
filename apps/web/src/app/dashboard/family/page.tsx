import type { Metadata } from "next";
import { FamilyDashboard } from "@/components/dashboard/family-dashboard";
import { AppShell } from "@/components/layout/app-shell";

export const metadata: Metadata = { title: "Family Dashboard" };

export default function FamilyDashboardPage() {
  return (
    <AppShell>
      <FamilyDashboard />
    </AppShell>
  );
}
