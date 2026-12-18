"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { NouveauButton, NouveauCard } from "@/components/nouveau";
import { useWorkspaceSession } from "@/hooks/use-workspace-session";
import { useLanguage } from "@/lib/i18n/language-context";

export function DashboardRouter() {
  const router = useRouter();
  const { t } = useLanguage();
  const { loading, error, profile } = useWorkspaceSession();

  useEffect(() => {
    if (loading || !profile) return;
    if (profile.roles.length === 1) {
      const onlyRole = profile.roles[0];
      if (onlyRole === "ELDER") router.replace("/dashboard/elder");
      if (onlyRole === "FAMILY") router.replace("/dashboard/family");
      if (onlyRole === "CARETAKER") router.replace("/dashboard/caretaker");
      if (onlyRole === "ADMIN") router.replace("/admin");
    }
  }, [loading, profile, router]);

  if (loading) {
    return (
      <div
        className="space-y-4"
        role="status"
        aria-busy="true"
        aria-label={t.common.loadingWorkspace}
      >
        <div className="h-32 animate-pulse rounded-xl bg-[#f5f2dc]" />
        <div className="h-48 animate-pulse rounded-xl bg-[#f5f2dc]" />
      </div>
    );
  }

  if (error) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-[#800020]/35 bg-[#fae8ec] p-5 text-[#800020]"
      >
        {error}
      </div>
    );
  }

  return (
    <NouveauCard ornate className="space-y-5 p-6">
      <h1 className="text-2xl font-bold text-[#1c2526]">{t.dashboards.selectWorkspaceTitle}</h1>
      <p className="text-base text-[#495858]">{t.dashboards.selectWorkspaceBody}</p>
      <div className="flex flex-wrap gap-3">
        {profile?.roles.includes("ELDER") && (
          <NouveauButton asChild>
            <Link href="/dashboard/elder">{t.nav.elderWorkspace}</Link>
          </NouveauButton>
        )}
        {profile?.roles.includes("FAMILY") && (
          <NouveauButton asChild variant="secondary">
            <Link href="/dashboard/family">{t.nav.familyWorkspace}</Link>
          </NouveauButton>
        )}
        {profile?.roles.includes("CARETAKER") && (
          <NouveauButton asChild variant="outline">
            <Link href="/dashboard/caretaker">{t.nav.caretakerWorkspace}</Link>
          </NouveauButton>
        )}
        {profile?.roles.includes("ADMIN") && (
          <NouveauButton asChild variant="outline">
            <Link href="/admin">{t.nav.admin}</Link>
          </NouveauButton>
        )}
      </div>
    </NouveauCard>
  );
}
