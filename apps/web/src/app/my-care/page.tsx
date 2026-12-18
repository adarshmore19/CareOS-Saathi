import type { Metadata } from "next";
import { MyCareWorkspace } from "@/components/care/my-care-workspace";
import { AppShell } from "@/components/layout/app-shell";

export const metadata: Metadata = { title: "My Care" };

export default function MyCarePage() {
  return (
    <AppShell>
      <MyCareWorkspace />
    </AppShell>
  );
}
