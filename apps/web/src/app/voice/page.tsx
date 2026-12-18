import type { Metadata } from "next";
import { AppShell } from "@/components/layout/app-shell";
import { VoiceWorkspace } from "@/components/modules/voice-workspace";

export const metadata: Metadata = { title: "Voice Assistant" };

export default function VoicePage() {
  return (
    <AppShell>
      <VoiceWorkspace />
    </AppShell>
  );
}
