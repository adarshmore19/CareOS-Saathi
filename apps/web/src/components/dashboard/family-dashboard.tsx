"use client";

import { useState } from "react";
import { AlertCircle, CheckCircle2, KeyRound, Plus, Send, Users } from "lucide-react";
import { CareOverviewCards } from "@/components/care/care-overview-cards";
import { NotificationsPanel } from "@/components/care/notifications-panel";
import { RelationshipManager } from "@/components/dashboard/relationship-manager";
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

export function FamilyDashboard() {
  const { loading, error, accessToken, profile, elders, reload } = useWorkspaceSession();
  const { t } = useLanguage();
  const [selectedElderId, setSelectedElderId] = useState<string | null>(null);

  const [newElderName, setNewElderName] = useState("");
  const [newRelationship, setNewRelationship] = useState("parent");
  const [inviteToken, setInviteToken] = useState("");
  const [connectEmail, setConnectEmail] = useState("");
  const [connectRelationship, setConnectRelationship] = useState("son/daughter");

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const activeElder = elders.find((e) => e.id === selectedElderId) ?? elders[0] ?? null;
  const { overview, notifications, unreadCount, refreshCare } = useCareSummary(
    activeElder?.id,
    accessToken
  );

  async function handleCreateElder(e: React.FormEvent) {
    e.preventDefault();
    if (!accessToken) return;
    setSubmitting(true);
    setActionError(null);
    setStatusMessage(null);
    try {
      const res = await identityService.createElder(
        {
          fullName: newElderName.trim(),
          relationship: newRelationship.trim(),
          preferredLanguage: profile?.preferredLanguage ?? "en",
        },
        accessToken
      );
      setNewElderName("");
      setSelectedElderId(res.data.id);
      setStatusMessage(res.data.fullName);
      reload();
    } catch (err) {
      setActionError(err instanceof ApiClientError ? err.message : t.common.unexpectedErrorBody);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAcceptToken(e: React.FormEvent) {
    e.preventDefault();
    if (!accessToken || !inviteToken.trim()) return;
    setSubmitting(true);
    setActionError(null);
    setStatusMessage(null);
    try {
      await identityService.acceptInvitation(inviteToken.trim(), accessToken);
      setInviteToken("");
      setStatusMessage(t.dashboards.connectedEldersHeading);
      reload();
    } catch (err) {
      setActionError(err instanceof ApiClientError ? err.message : t.common.unexpectedErrorBody);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConnectionRequest(e: React.FormEvent) {
    e.preventDefault();
    if (!accessToken || !connectEmail.trim()) return;
    setSubmitting(true);
    setActionError(null);
    setStatusMessage(null);
    try {
      const res = await identityService.requestFamilyConnection(
        { elderEmail: connectEmail.trim(), relationship: connectRelationship.trim() },
        accessToken
      );
      setConnectEmail("");
      setStatusMessage(res.data.message);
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
          <Badge variant="info">
            <Users className="h-4 w-4" aria-hidden="true" />
            <span>{t.dashboards.familyBadge}</span>
          </Badge>
          <h1 className="text-3xl font-bold text-[#1c2526]">{t.dashboards.familyTitle}</h1>
          <p className="max-w-2xl text-base text-[#495858]">{t.dashboards.familyIntro}</p>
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

      <NouveauCard className="space-y-4 p-6">
        <h2 className="text-xl font-bold text-[#1c2526]">{t.dashboards.connectedEldersHeading}</h2>
        {elders.length === 0 ? (
          <p className="text-base text-[#495858]">{t.dashboards.connectedEldersEmpty}</p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {elders.map((elder) => {
              const selected = activeElder?.id === elder.id;
              return (
                <button
                  key={elder.id}
                  type="button"
                  onClick={() => setSelectedElderId(elder.id)}
                  className={`rounded-xl border p-4 text-left transition-colors ${
                    selected
                      ? "border-[#008080] bg-[#e6f3f2] ring-2 ring-[#008080]"
                      : "border-[#d6ceb0] bg-[#fffff0] hover:border-[#cfb53b]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-lg font-bold text-[#1c2526]">{elder.fullName}</p>
                    <Badge variant="outline">{elder.permissionLevel ?? "ACTIVE"}</Badge>
                  </div>
                  <p className="mt-1 text-sm text-[#495858]">
                    {t.onboarding.languageLabel}: {elder.preferredLanguage.toUpperCase()}
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </NouveauCard>

      {activeElder && accessToken && (
        <>
          <CareOverviewCards
            elder={activeElder}
            overview={overview}
            accessToken={accessToken}
            currentUserId={profile?.id}
            mode="FAMILY"
            onChanged={refreshCare}
          />
          <NotificationsPanel
            notifications={notifications}
            unreadCount={unreadCount}
            accessToken={accessToken}
            onUpdated={refreshCare}
          />
          <RelationshipManager
            elderId={activeElder.id}
            accessToken={accessToken}
            canManageFamily={activeElder.permissions?.includes("MANAGE_FAMILY") ?? false}
            canManageCare={activeElder.permissions?.includes("MANAGE_CARE") ?? false}
          />
        </>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <NouveauCard className="space-y-4 p-6">
          <h3 className="text-lg font-bold text-[#1c2526]">{t.dashboards.createElderHeading}</h3>
          <form onSubmit={(e) => void handleCreateElder(e)} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="new-elder-name">{t.onboarding.elderFullNameLabel}</Label>
              <Input
                id="new-elder-name"
                required
                value={newElderName}
                onChange={(e) => setNewElderName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="new-elder-rel">{t.onboarding.relationshipLabel}</Label>
              <Input
                id="new-elder-rel"
                required
                value={newRelationship}
                onChange={(e) => setNewRelationship(e.target.value)}
              />
            </div>
            <NouveauButton type="submit" disabled={submitting} className="w-full">
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{t.dashboards.createElderHeading}</span>
            </NouveauButton>
          </form>
        </NouveauCard>

        <NouveauCard className="space-y-4 p-6">
          <h3 className="text-lg font-bold text-[#1c2526]">{t.dashboards.acceptInviteHeading}</h3>
          <form onSubmit={(e) => void handleAcceptToken(e)} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="family-accept-token">{t.dashboards.acceptInviteHeading}</Label>
              <Input
                id="family-accept-token"
                required
                value={inviteToken}
                onChange={(e) => setInviteToken(e.target.value)}
                className="font-mono text-sm"
              />
            </div>
            <NouveauButton
              type="submit"
              variant="secondary"
              disabled={submitting}
              className="w-full"
            >
              <KeyRound className="h-4 w-4" aria-hidden="true" />
              <span>{t.dashboards.acceptInviteButton}</span>
            </NouveauButton>
          </form>
        </NouveauCard>

        <NouveauCard className="space-y-4 p-6">
          <h3 className="text-lg font-bold text-[#1c2526]">
            {t.dashboards.requestConnectionHeading}
          </h3>
          <form onSubmit={(e) => void handleConnectionRequest(e)} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="connect-elder-email">{t.auth.emailLabel}</Label>
              <Input
                id="connect-elder-email"
                type="email"
                required
                value={connectEmail}
                onChange={(e) => setConnectEmail(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="connect-relationship">{t.onboarding.relationshipLabel}</Label>
              <Input
                id="connect-relationship"
                required
                value={connectRelationship}
                onChange={(e) => setConnectRelationship(e.target.value)}
              />
            </div>
            <NouveauButton type="submit" variant="outline" disabled={submitting} className="w-full">
              <Send className="h-4 w-4" aria-hidden="true" />
              <span>{t.dashboards.requestConnectionButton}</span>
            </NouveauButton>
          </form>
        </NouveauCard>
      </div>

      <UpcomingModulesGrid title={t.dashboards.upcomingModules} />
    </div>
  );
}
