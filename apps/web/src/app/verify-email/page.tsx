import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { VerifyEmailCard } from "@/components/auth/verify-email-card";

export const metadata: Metadata = { title: "Verify email" };

export default function VerifyEmailPage() {
  return (
    <AuthShell screen="verify">
      <Suspense fallback={<div className="h-32 animate-pulse rounded-xl bg-[#f5f2dc]" />}>
        <VerifyEmailCard />
      </Suspense>
    </AuthShell>
  );
}
