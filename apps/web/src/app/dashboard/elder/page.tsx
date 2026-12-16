import type { Metadata } from "next";
import { ElderDashboard } from "@/components/dashboard/elder-dashboard";
import { AppShell } from "@/components/layout/app-shell";

export const metadata: Metadata = { title: "Elder Dashboard" };

export default function ElderDashboardPage() {
  return (
    <AppShell>
      <ElderDashboard />
    </AppShell>
  );
}
