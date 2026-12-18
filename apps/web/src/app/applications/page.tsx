import type { Metadata } from "next";
import { AppShell } from "@/components/layout/app-shell";
import { ApplicationsWorkspace } from "@/components/modules/applications-workspace";

export const metadata: Metadata = { title: "Applications" };

export default function ApplicationsPage() {
  return (
    <AppShell>
      <ApplicationsWorkspace />
    </AppShell>
  );
}
