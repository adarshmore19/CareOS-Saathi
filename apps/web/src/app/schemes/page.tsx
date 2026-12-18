import type { Metadata } from "next";
import { AppShell } from "@/components/layout/app-shell";
import { SchemesWorkspace } from "@/components/modules/schemes-workspace";

export const metadata: Metadata = { title: "Government Schemes" };

export default function SchemesPage() {
  return (
    <AppShell>
      <SchemesWorkspace />
    </AppShell>
  );
}
