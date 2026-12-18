"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Users } from "lucide-react";
import { CareOverviewCards } from "@/components/care/care-overview-cards";
import { ElderSwitcher } from "@/components/care/elder-switcher";
import { RelationshipManager } from "@/components/dashboard/relationship-manager";
import { NouveauCard } from "@/components/nouveau";
import { useCareSummary } from "@/hooks/use-care-summary";
import { useWorkspaceSession } from "@/hooks/use-workspace-session";
import { useLanguage } from "@/lib/i18n/language-context";

export function FamilyCircleWorkspace() {
  const { loading, accessToken, profile, elders } = useWorkspaceSession();
  const { t } = useLanguage();
  const [selectedElderId, setSelectedElderId] = useState("");

  useEffect(() => {
    const first = elders[0];
    if (!selectedElderId && first) {
      setSelectedElderId(first.id);
    }
  }, [elders, selectedElderId]);

  const activeElder = elders.find((item) => item.id === selectedElderId) ?? null;
  const { overview, refreshCare } = useCareSummary(selectedElderId || undefined, accessToken);
  const canManageFamily = Boolean(activeElder?.permissions?.includes("MANAGE_FAMILY"));
  const canManageCare = Boolean(activeElder?.permissions?.includes("MANAGE_CARE"));

  if (loading) {
    return <p className="py-8 text-base text-[#495858]">{t.common.loadingWorkspace}</p>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#cfb53b]/60 bg-[#fffdd0] text-[#008080]">
            <Users className="h-6 w-6" aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-3xl font-bold text-[#1c2526]">{t.nav.careCircleInfo}</h1>
            <p className="text-base text-[#495858]">
              Coordinate authorized elders, family guardians, and caretakers with live care
              summaries.
            </p>
          </div>
        </div>
        <ElderSwitcher
          elders={elders}
          selectedElderId={selectedElderId}
          onSelect={setSelectedElderId}
        />
      </div>

      {!activeElder ? (
        <NouveauCard className="space-y-4 p-6">
          <p className="text-base text-[#495858]">{t.care.noElderSelected}</p>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/dashboard/elder"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#d6ceb0] px-4 text-sm font-medium text-[#008080] hover:bg-[#fffdd0]"
            >
              <span>{t.nav.elderWorkspace}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/dashboard/family"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#d6ceb0] px-4 text-sm font-medium text-[#008080] hover:bg-[#fffdd0]"
            >
              <span>{t.nav.familyWorkspace}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </NouveauCard>
      ) : (
        <div className="space-y-6">
          {overview && accessToken && (
            <CareOverviewCards
              elder={activeElder}
              overview={overview}
              accessToken={accessToken}
              currentUserId={profile?.id}
              mode="FAMILY"
              onChanged={() => void refreshCare()}
            />
          )}
          {accessToken && (
            <RelationshipManager
              elderId={activeElder.id}
              accessToken={accessToken}
              canManageFamily={canManageFamily}
              canManageCare={canManageCare}
            />
          )}
        </div>
      )}
    </div>
  );
}
