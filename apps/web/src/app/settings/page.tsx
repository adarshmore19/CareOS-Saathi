import type { Metadata } from "next";
import { AppShell } from "@/components/layout/app-shell";
import { SettingsWorkspace } from "@/components/modules/profile-settings-workspaces";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <AppShell>
      <SettingsWorkspace />
    </AppShell>
  );
}
