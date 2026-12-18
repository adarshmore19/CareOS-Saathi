import type { Metadata } from "next";
import { AppShell } from "@/components/layout/app-shell";
import { AdminWorkspace } from "@/components/modules/admin-workspace";

export const metadata: Metadata = { title: "Admin" };

export default function AdminPage() {
  return (
    <AppShell>
      <AdminWorkspace />
    </AppShell>
  );
}
