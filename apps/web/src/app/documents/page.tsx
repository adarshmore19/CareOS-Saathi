import type { Metadata } from "next";
import { AppShell } from "@/components/layout/app-shell";
import { DocumentsWorkspace } from "@/components/modules/documents-workspace";

export const metadata: Metadata = { title: "Documents" };

export default function DocumentsPage() {
  return (
    <AppShell>
      <DocumentsWorkspace />
    </AppShell>
  );
}
