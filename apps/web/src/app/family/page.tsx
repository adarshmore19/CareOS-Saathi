import type { Metadata } from "next";
import { AppShell } from "@/components/layout/app-shell";
import { FamilyCircleWorkspace } from "@/components/modules/family-circle-workspace";

export const metadata: Metadata = { title: "Care Circle Info" };

export default function FamilyPage() {
  return (
    <AppShell>
      <FamilyCircleWorkspace />
    </AppShell>
  );
}
