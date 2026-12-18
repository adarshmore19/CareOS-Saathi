import type { Metadata } from "next";
import { AppShell } from "@/components/layout/app-shell";
import { ProfileWorkspace } from "@/components/modules/profile-settings-workspaces";

export const metadata: Metadata = { title: "Profile" };

export default function ProfilePage() {
  return (
    <AppShell>
      <ProfileWorkspace />
    </AppShell>
  );
}
