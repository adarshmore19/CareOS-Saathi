"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2, Settings, UserCog } from "lucide-react";
import type { NotificationPreference, SupportedLanguage } from "@careos-saathi/shared-types";
import { FloralFrame, NouveauButton, NouveauCard } from "@/components/nouveau";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { useWorkspaceSession } from "@/hooks/use-workspace-session";
import { ApiClientError } from "@/lib/api-client";
import { useLanguage } from "@/lib/i18n/language-context";
import { careService } from "@/services/care.service";
import { identityService } from "@/services/identity.service";

export function ProfileWorkspace() {
  const { loading, accessToken, profile, reload } = useWorkspaceSession();
  const { setLanguage, t } = useLanguage();
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [preferredLanguage, setPreferredLanguage] = useState<SupportedLanguage>("en");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (profile) {
      setFullName(profile.fullName);
      setPhone(profile.phone ?? "");
      setPreferredLanguage(profile.preferredLanguage);
    }
  }, [profile]);

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!accessToken) return;
    setSaving(true);
    setFeedback(null);
    setErrorMessage(null);
    try {
      await identityService.updateMyProfile(
        {
          fullName: fullName.trim(),
          phone: phone.trim() || null,
          preferredLanguage,
        },
        accessToken
      );
      setLanguage(preferredLanguage);
      setFeedback("Profile updated cleanly.");
      reload();
    } catch (err) {
      setErrorMessage(err instanceof ApiClientError ? err.message : t.common.unexpectedErrorBody);
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <p className="py-8 text-base text-[#495858]">{t.common.loadingWorkspace}</p>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#cfb53b]/60 bg-[#fffdd0] text-[#008080]">
          <UserCog className="h-6 w-6" aria-hidden="true" />
        </span>
        <div>
          <h1 className="text-3xl font-bold text-[#1c2526]">{t.modules.profileTitle}</h1>
          <p className="text-base text-[#495858]">{t.modules.profileSubtitle}</p>
        </div>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-[#800020]/30 bg-[#800020]/5 p-4 text-[#800020]"
        >
          <AlertCircle className="mr-2 inline h-4 w-4" aria-hidden="true" />
          {errorMessage}
        </div>
      )}
      {feedback && (
        <div
          role="status"
          className="rounded-xl border border-[#008080]/30 bg-[#008080]/5 p-4 text-[#006666]"
        >
          <CheckCircle2 className="mr-2 inline h-4 w-4" aria-hidden="true" />
          {feedback}
        </div>
      )}

      {profile && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <FloralFrame>
              <h2 className="mb-4 text-xl font-bold text-[#1c2526]">Identity Details</h2>
              <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="prof-email">Account email</Label>
                  <Input id="prof-email" value={profile.email} disabled />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="prof-name">Full name</Label>
                  <Input
                    id="prof-name"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="prof-phone">Phone number</Label>
                  <Input
                    id="prof-phone"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91..."
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="prof-lang">{t.languageLabel}</Label>
                  <Select
                    id="prof-lang"
                    value={preferredLanguage}
                    onChange={(e) => setPreferredLanguage(e.target.value as SupportedLanguage)}
                  >
                    <option value="en">English</option>
                    <option value="hi">हिन्दी (Hindi)</option>
                    <option value="mr">मराठी (Marathi)</option>
                  </Select>
                </div>
                <NouveauButton type="submit" disabled={saving}>
                  {saving ? t.common.saving : t.common.saveChanges}
                </NouveauButton>
              </form>
            </FloralFrame>
          </div>

          <div className="lg:col-span-5">
            <NouveauCard className="space-y-4 p-6">
              <h2 className="text-xl font-bold text-[#1c2526]">Assigned Roles</h2>
              <div className="flex flex-wrap gap-2">
                {profile.roles.map((role) => (
                  <Badge key={role} variant="success">
                    {role}
                  </Badge>
                ))}
              </div>
              <p className="text-sm text-[#495858]">
                Onboarding status: {profile.onboardingCompleted ? "Completed" : "Pending"}
              </p>
              <Link
                href="/settings"
                className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-[#008080] underline"
              >
                Open notification preferences
              </Link>
            </NouveauCard>
          </div>
        </div>
      )}
    </div>
  );
}

export function SettingsWorkspace() {
  const { loading, accessToken } = useWorkspaceSession();
  const { t } = useLanguage();
  const [prefs, setPrefs] = useState<NotificationPreference | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!accessToken) return;
    careService
      .getNotificationPreferences(accessToken)
      .then((res) => setPrefs(res.data))
      .catch((err) =>
        setErrorMessage(err instanceof ApiClientError ? err.message : t.common.unexpectedErrorBody)
      );
  }, [accessToken, t.common.unexpectedErrorBody]);

  async function handleSavePrefs(e: React.FormEvent) {
    e.preventDefault();
    if (!accessToken || !prefs) return;
    setSaving(true);
    setFeedback(null);
    setErrorMessage(null);
    try {
      const res = await careService.updateNotificationPreferences(
        {
          medicationReminders: prefs.medicationReminders,
          appointmentReminders: prefs.appointmentReminders,
          taskReminders: prefs.taskReminders,
          documentExpiryAlerts: prefs.documentExpiryAlerts,
          applicationUpdates: prefs.applicationUpdates,
          schemeUpdates: prefs.schemeUpdates,
          preferredChannel: prefs.preferredChannel,
          quietHoursStart: prefs.quietHoursStart || null,
          quietHoursEnd: prefs.quietHoursEnd || null,
        },
        accessToken
      );
      setPrefs(res.data);
      setFeedback("Notification preferences saved.");
    } catch (err) {
      setErrorMessage(err instanceof ApiClientError ? err.message : t.common.unexpectedErrorBody);
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <p className="py-8 text-base text-[#495858]">{t.common.loadingWorkspace}</p>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#cfb53b]/60 bg-[#fffdd0] text-[#008080]">
          <Settings className="h-6 w-6" aria-hidden="true" />
        </span>
        <div>
          <h1 className="text-3xl font-bold text-[#1c2526]">{t.modules.settingsTitle}</h1>
          <p className="text-base text-[#495858]">{t.modules.settingsSubtitle}</p>
        </div>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-[#800020]/30 bg-[#800020]/5 p-4 text-[#800020]"
        >
          {errorMessage}
        </div>
      )}
      {feedback && (
        <div
          role="status"
          className="rounded-xl border border-[#008080]/30 bg-[#008080]/5 p-4 text-[#006666]"
        >
          {feedback}
        </div>
      )}

      {prefs && (
        <FloralFrame>
          <h2 className="mb-4 text-xl font-bold text-[#1c2526]">Reminder &amp; Alert Controls</h2>
          <form onSubmit={(e) => void handleSavePrefs(e)} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              {(
                [
                  ["medicationReminders", "Medication reminders & missed-dose alerts"],
                  ["appointmentReminders", "Doctor appointments & follow-up reminders"],
                  ["taskReminders", "Care task due reminders"],
                  ["documentExpiryAlerts", "Document expiry alerts"],
                  ["applicationUpdates", "Benefit application status updates"],
                  ["schemeUpdates", "Verified scheme catalog updates"],
                ] as const
              ).map(([key, label]) => (
                <label
                  key={key}
                  className="flex min-h-11 items-center gap-2.5 rounded-xl border border-[#d6ceb0] bg-[#fffff9] px-3.5 py-2 text-sm font-medium"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(prefs[key])}
                    onChange={(e) => setPrefs({ ...prefs, [key]: e.target.checked })}
                    className="h-5 w-5 accent-[#008080]"
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="pref-channel">Preferred delivery channel</Label>
                <Select
                  id="pref-channel"
                  value={prefs.preferredChannel}
                  onChange={(e) =>
                    setPrefs({ ...prefs, preferredChannel: e.target.value as "IN_APP" | "EMAIL" })
                  }
                >
                  <option value="IN_APP">In-App Neutral Alerts</option>
                  <option value="EMAIL">Email Notifications</option>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="quiet-start">Quiet hours start (HH:MM)</Label>
                <Input
                  id="quiet-start"
                  placeholder="22:00"
                  value={prefs.quietHoursStart ?? ""}
                  onChange={(e) => setPrefs({ ...prefs, quietHoursStart: e.target.value || null })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="quiet-end">Quiet hours end (HH:MM)</Label>
                <Input
                  id="quiet-end"
                  placeholder="07:00"
                  value={prefs.quietHoursEnd ?? ""}
                  onChange={(e) => setPrefs({ ...prefs, quietHoursEnd: e.target.value || null })}
                />
              </div>
            </div>

            <NouveauButton type="submit" disabled={saving}>
              {saving ? t.common.saving : "Save notification preferences"}
            </NouveauButton>
          </form>
        </FloralFrame>
      )}
    </div>
  );
}
