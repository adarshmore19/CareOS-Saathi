import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { LoginForm } from "@/components/auth/login-form";
import { DemoLoginCards } from "@/components/demo/demo-login-cards";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <AuthShell screen="login" belowContent={<DemoLoginCards />}>
      <Suspense fallback={<div className="h-48 animate-pulse rounded-xl bg-[#f5f2dc]" />}>
        <LoginForm />
      </Suspense>
    </AuthShell>
  );
}
