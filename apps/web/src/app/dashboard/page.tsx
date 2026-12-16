import type { Metadata } from "next";
import { DashboardRouter } from "@/components/dashboard/dashboard-router";
import { AppShell } from "@/components/layout/app-shell";

export const metadata: Metadata = { title: "Dashboard" };

export default function DashboardIndexPage() {
  return (
    <AppShell>
      <DashboardRouter />
    </AppShell>
  );
}
