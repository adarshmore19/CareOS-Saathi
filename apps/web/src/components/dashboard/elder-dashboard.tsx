"use client";

import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, ShieldCheck, UserCheck } from "lucide-react";
import type { ConsentRecord } from "@careos-saathi/shared-types";
import { CareOverviewCards } from "@/components/care/care-overview-cards";
import { NotificationsPanel } from "@/components/care/notifications-panel";
import { RelationshipManager } from "@/components/dashboard/relationship-manager";
import { UpcomingModulesGrid } from "@/components/dashboard/upcoming-modules-grid";
import {
  DecorativeSectionHeading,
  FloralFrame,
  NouveauButton,
  NouveauCard,
} from "@/components/nouveau";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useCareSummary } from "@/hooks/use-care-summary";
import { useWorkspaceSession } from "@/hooks/use-workspace-session";
import { ApiClientError } from "@/lib/api-client";
import { useLanguage } from "@/lib/i18n/language-context";
import { identityService } from "@/services/identity.service";

export function ElderDashboard() {
  const { loading, error, accessToken, profile, elders, reload } = useWorkspaceSession();
  const { t } = useLanguage();
  const ownElder = elders.find((e) => e.userId === profile?.id) ?? elders[0] ?? null;
  const { overview, notifications, unreadCount, refreshCare } = useCareSummary(
    ownElder?.id,
    accessToken
  );

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [consents, setConsents] = useState<ConsentRecord[]>([]);

  useEffect(() => {
    if (ownElder) {
      setFullName(ownElder.fullName);
      setPhone(ownElder.phone ?? "");
      setAddress(ownElder.address ?? "");
    } else if (profile) {
      setFullName(profile.fullName);
      setPhone(profile.phone ?? "");
    }
  }, [ownElder, profile]);

  useEffect(() => {
    if (!ownElder || !accessToken) return;
    identityService
      .listConsents(ownElder.id, accessToken)
      .then((res) => setConsents(res.data))
      .catch(() => {});
  }, [ownElder, accessToken]);

  async function handleProfileSave(e: React.FormEvent) {
    e.preventDefault();
    if (!accessToken || !ownElder) return;
    setSaving(true);
    setSaveError(null);
    setSaveMessage(null);
    try {
      await identityService.updateElder(
        ownElder.id,
        {
          fullName: fullName.trim(),
          phone: phone.trim() || null,
          address: address.trim() || null,
        },
        accessToken
      );
      setSaveMessage(t.dashboards.elderProfileSaved);
      reload();
    } catch (err) {
      setSaveError(err instanceof ApiClientError ? err.message : t.common.unexpectedErrorBody);
    } finally {
      setSaving(false);
    }
  }

  async function handleRevokeConsent(consentId: string) {
    if (!accessToken || !ownElder) return;
    try {
      const res = await identityService.revokeConsent(ownElder.id, consentId, accessToken);
      setConsents((prev) => prev.map((c) => (c.id === consentId ? res.data : c)));
    } catch (err) {
      setSaveError(err instanceof ApiClientError ? err.message : t.common.unexpectedErrorBody);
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
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <Badge variant="success">
              <UserCheck className="h-4 w-4" aria-hidden="true" />
              <span>{t.dashboards.elderBadge}</span>
            </Badge>
            <h1 className="text-3xl font-bold text-[#1c2526]">
              {t.dashboards.elderWelcomePrefix}, {profile?.fullName ?? ""}
            </h1>
            <p className="max-w-2xl text-base text-[#495858]">
              {t.dashboards.elderTitle}. {t.dashboards.elderIntro}
            </p>
          </div>
        </div>
      </FloralFrame>

      {ownElder && accessToken && (
        <>
          <CareOverviewCards
            elder={ownElder}
            overview={overview}
            accessToken={accessToken}
            currentUserId={profile?.id}
            mode="ELDER"
            onChanged={refreshCare}
          />

          <NotificationsPanel
            notifications={notifications}
            unreadCount={unreadCount}
            accessToken={accessToken}
            onUpdated={refreshCare}
          />

          <NouveauCard ornate className="p-6">
            <DecorativeSectionHeading
              eyebrow={t.dashboards.elderProfileEyebrow}
              title={t.dashboards.elderProfileHeading}
              description={t.dashboards.elderProfileDescription}
            />

            {saveError && (
              <div
                role="alert"
                className="mt-4 flex items-center gap-2 rounded-xl border border-[#800020]/35 bg-[#fae8ec] p-3.5 text-sm text-[#800020]"
              >
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <p>{saveError}</p>
              </div>
            )}

            {saveMessage && (
              <div
                role="status"
                className="mt-4 flex items-center gap-2 rounded-xl border border-[#808000]/40 bg-[#f4f6dc] p-3.5 text-sm text-[#3d4300]"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <p>{saveMessage}</p>
              </div>
            )}

            <form onSubmit={(e) => void handleProfileSave(e)} className="mt-5 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="elder-profile-name">{t.onboarding.fullNameLabel}</Label>
                  <Input
                    id="elder-profile-name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="elder-profile-phone">{t.onboarding.phoneLabel}</Label>
                  <Input
                    id="elder-profile-phone"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="elder-profile-address">{t.onboarding.addressLabel}</Label>
                <Textarea
                  id="elder-profile-address"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                />
              </div>
              <NouveauButton type="submit" disabled={saving}>
                {saving ? t.common.saving : t.common.saveChanges}
              </NouveauButton>
            </form>
          </NouveauCard>

          <RelationshipManager
            elderId={ownElder.id}
            accessToken={accessToken}
            canManageFamily={true}
            canManageCare={true}
          />

          <NouveauCard className="space-y-4 p-6">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="h-5 w-5 text-[#008080]" aria-hidden="true" />
              <h2 className="text-xl font-bold text-[#1c2526]">{t.dashboards.consentHeading}</h2>
            </div>
            {consents.length === 0 ? (
              <p className="text-sm text-[#495858]">{t.dashboards.consentEmpty}</p>
            ) : (
              <ul className="space-y-2.5">
                {consents.map((c) => (
                  <li
                    key={c.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#d6ceb0] bg-[#fffff0] p-3.5 text-sm"
                  >
                    <div>
                      <p className="font-bold text-[#1c2526]">{c.consentType}</p>
                      <p className="font-mono text-xs text-[#495858]">
                        {new Date(c.grantedAt).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={c.status === "GRANTED" ? "success" : "destructive"}>
                        {c.status}
                      </Badge>
                      {c.status === "GRANTED" && (
                        <NouveauButton
                          size="sm"
                          variant="outline"
                          onClick={() => void handleRevokeConsent(c.id)}
                        >
                          {t.common.revoke}
                        </NouveauButton>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </NouveauCard>
        </>
      )}

      <UpcomingModulesGrid title={t.dashboards.upcomingModules} />
    </div>
  );
}
