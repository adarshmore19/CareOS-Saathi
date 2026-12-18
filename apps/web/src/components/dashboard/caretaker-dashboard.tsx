"use client";

import { useState } from "react";
import { AlertCircle, CheckCircle2, HeartHandshake, KeyRound } from "lucide-react";
import { CareOverviewCards } from "@/components/care/care-overview-cards";
import { NotificationsPanel } from "@/components/care/notifications-panel";
import { UpcomingModulesGrid } from "@/components/dashboard/upcoming-modules-grid";
import { FloralFrame, NouveauButton, NouveauCard } from "@/components/nouveau";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCareSummary } from "@/hooks/use-care-summary";
import { useWorkspaceSession } from "@/hooks/use-workspace-session";
import { ApiClientError } from "@/lib/api-client";
import { useLanguage } from "@/lib/i18n/language-context";
import { identityService } from "@/services/identity.service";

export function CaretakerDashboard() {
  const { loading, error, accessToken, profile, elders, reload } = useWorkspaceSession();
  const { t } = useLanguage();
  const [selectedElderId, setSelectedElderId] = useState<string | null>(null);
  const activeElder = elders.find((e) => e.id === selectedElderId) ?? elders[0] ?? null;
  const { overview, notifications, unreadCount, refreshCare } = useCareSummary(
    activeElder?.id,
    accessToken
  );
  const [inviteToken, setInviteToken] = useState("");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleAcceptToken(e: React.FormEvent) {
    e.preventDefault();
    if (!accessToken || !inviteToken.trim()) return;
    setSubmitting(true);
    setActionError(null);
    setStatusMessage(null);
    try {
      await identityService.acceptInvitation(inviteToken.trim(), accessToken);
      setInviteToken("");
      setStatusMessage(t.dashboards.assignedEldersHeading);
      reload();
    } catch (err) {
      setActionError(err instanceof ApiClientError ? err.message : t.common.unexpectedErrorBody);
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div
        className="space-y-4"
        role="status"
        aria-busy="true"
        aria-label={t.common.loadingWorkspace}
      >
        <div className="h-32 animate-pulse rounded-xl bg-[#f5f2dc]" />
        <div className="h-56 animate-pulse rounded-xl bg-[#f5f2dc]" />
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
    <div className="space-y-8">
      <FloralFrame>
        <div className="space-y-2">
          <Badge variant="default">
            <HeartHandshake className="h-4 w-4" aria-hidden="true" />
            <span>{t.dashboards.caretakerBadge}</span>
          </Badge>
          <h1 className="text-3xl font-bold text-[#1c2526]">{t.dashboards.caretakerTitle}</h1>
          <p className="max-w-2xl text-base text-[#495858]">{t.dashboards.caretakerIntro}</p>
        </div>
      </FloralFrame>

      {actionError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-[#800020]/35 bg-[#fae8ec] p-4 text-sm text-[#800020]"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <p>{actionError}</p>
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-[#808000]/40 bg-[#f4f6dc] p-4 text-sm text-[#3d4300]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <p>{statusMessage}</p>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <NouveauCard className="space-y-4 p-6 lg:col-span-2">
          <h2 className="text-xl font-bold text-[#1c2526]">{t.dashboards.assignedEldersHeading}</h2>
          {elders.length === 0 ? (
            <p className="text-base text-[#495858]">{t.dashboards.assignedEldersEmpty}</p>
          ) : (
            <ul className="space-y-3">
              {elders.map((elder) => (
                <li key={elder.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedElderId(elder.id)}
                    className={`w-full rounded-xl border p-4 text-left transition-colors ${
                      activeElder?.id === elder.id
                        ? "border-[#008080] bg-[#e6f3f2] ring-2 ring-[#008080]"
                        : "border-[#d6ceb0] bg-[#fffff0]"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-lg font-bold text-[#1c2526]">{elder.fullName}</p>
                        <p className="text-sm text-[#495858]">
                          {t.onboarding.languageLabel}: {elder.preferredLanguage.toUpperCase()}
                          {elder.phone ? ` · ${elder.phone}` : ""}
                        </p>
                      </div>
                      <Badge variant="success">{elder.permissionLevel ?? "ACTIVE"}</Badge>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </NouveauCard>

        <NouveauCard className="space-y-4 p-6">
          <h2 className="text-xl font-bold text-[#1c2526]">
            {t.dashboards.acceptAssignmentHeading}
          </h2>
          <form onSubmit={(e) => void handleAcceptToken(e)} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="caretaker-accept-token">{t.dashboards.acceptInviteHeading}</Label>
              <Input
                id="caretaker-accept-token"
                required
                value={inviteToken}
                onChange={(e) => setInviteToken(e.target.value)}
                className="font-mono text-sm"
              />
            </div>
            <NouveauButton type="submit" disabled={submitting} className="w-full">
              <KeyRound className="h-4 w-4" aria-hidden="true" />
              <span>{submitting ? t.common.saving : t.dashboards.acceptAssignmentButton}</span>
            </NouveauButton>
          </form>
        </NouveauCard>
      </div>

      {activeElder && accessToken && (
        <>
          <CareOverviewCards
            elder={activeElder}
            overview={overview}
            accessToken={accessToken}
            currentUserId={profile?.id}
            mode="CARETAKER"
            onChanged={refreshCare}
          />
          <NotificationsPanel
            notifications={notifications}
            unreadCount={unreadCount}
            accessToken={accessToken}
            onUpdated={refreshCare}
          />
        </>
      )}

      <UpcomingModulesGrid title={t.dashboards.upcomingModules} />
    </div>
  );
}
