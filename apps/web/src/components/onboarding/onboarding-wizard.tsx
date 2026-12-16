"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  HeartHandshake,
  ShieldCheck,
  UserCheck,
  Users,
} from "lucide-react";
import type { SupportedLanguage, UserRole } from "@careos-saathi/shared-types";
import { FloralFrame, NouveauButton, NouveauCard } from "@/components/nouveau";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ApiClientError } from "@/lib/api-client";
import { useLanguage } from "@/lib/i18n/language-context";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { identityService } from "@/services/identity.service";
import { cn } from "@/lib/utils";

const ROLE_ICONS: Record<UserRole, typeof UserCheck> = {
  ELDER: UserCheck,
  FAMILY: Users,
  CARETAKER: HeartHandshake,
};

const ROLE_ORDER: readonly UserRole[] = ["ELDER", "FAMILY", "CARETAKER"];

export function OnboardingWizard() {
  const router = useRouter();
  const { t, language, setLanguage } = useLanguage();
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [checkingExisting, setCheckingExisting] = useState(true);
  const [accessToken, setAccessToken] = useState<string | null>(null);

  const [role, setRole] = useState<UserRole>("ELDER");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [preferredLanguage, setPreferredLanguage] = useState<SupportedLanguage>(language);

  const [createElderNow, setCreateElderNow] = useState(true);
  const [elderFullName, setElderFullName] = useState("");
  const [elderDob, setElderDob] = useState("");
  const [elderGender, setElderGender] = useState("");
  const [elderAddress, setElderAddress] = useState("");
  const [familyRelationship, setFamilyRelationship] = useState("son/daughter");

  const [invitationToken, setInvitationToken] = useState("");
  const [acceptedConsent, setAcceptedConsent] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const supabase = createSupabaseBrowserClient();
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (!session) {
          router.replace("/login?next=/onboarding");
          return;
        }
        if (!active) return;

        setAccessToken(session.access_token);
        const metaName = session.user.user_metadata?.full_name;
        if (typeof metaName === "string" && metaName.trim()) {
          setFullName(metaName.trim());
        }

        try {
          const profileRes = await identityService.getMyProfile(session.access_token);
          if (profileRes.data.onboardingCompleted) {
            router.replace("/dashboard");
            return;
          }
        } catch (err) {
          if (!(err instanceof ApiClientError && err.status === 404)) {
            // Allow user to retry cleanly if API had a transient failure.
          }
        }
      } finally {
        if (active) setCheckingExisting(false);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, [router]);

  function handleNextFromStep2() {
    setErrorMessage(null);
    if (fullName.trim().length < 2) {
      setErrorMessage(t.onboarding.nameMinError);
      return;
    }
    setStep(3);
  }

  function handleNextFromStep3() {
    setErrorMessage(null);
    if (role === "FAMILY" && createElderNow && elderFullName.trim().length < 2) {
      setErrorMessage(t.onboarding.elderNameMinError);
      return;
    }
    setStep(4);
  }

  async function handleFinish() {
    setErrorMessage(null);
    if (!acceptedConsent) {
      setErrorMessage(t.onboarding.consentRequiredError);
      return;
    }
    if (!accessToken) {
      setErrorMessage(t.auth.authServiceUnavailableError);
      return;
    }

    setSubmitting(true);
    try {
      const elderPayload =
        role === "ELDER"
          ? {
              fullName: fullName.trim(),
              dateOfBirth: elderDob || null,
              gender: elderGender.trim() || null,
              phone: phone.trim() || null,
              preferredLanguage,
              address: elderAddress.trim() || null,
            }
          : role === "FAMILY" && createElderNow
            ? {
                fullName: elderFullName.trim(),
                dateOfBirth: elderDob || null,
                gender: elderGender.trim() || null,
                preferredLanguage,
                address: elderAddress.trim() || null,
                relationship: familyRelationship.trim() || "guardian",
              }
            : undefined;

      await identityService.completeOnboarding(
        {
          role,
          fullName: fullName.trim(),
          phone: phone.trim() || null,
          preferredLanguage,
          acceptedPrivacyConsent: true,
          ...(elderPayload ? { elderProfile: elderPayload } : {}),
        },
        accessToken
      );

      if (role !== "ELDER" && invitationToken.trim()) {
        await identityService.acceptInvitation(invitationToken.trim(), accessToken);
      }

      setLanguage(preferredLanguage);
      router.push(`/dashboard/${role.toLowerCase()}`);
      router.refresh();
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage(t.common.unexpectedErrorBody);
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (checkingExisting) {
    return (
      <div
        className="mx-auto max-w-2xl p-8"
        role="status"
        aria-busy="true"
        aria-label={t.common.loadingWorkspace}
      >
        <div className="h-64 animate-pulse rounded-xl bg-[#f5f2dc]" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
      <FloralFrame>
        <NouveauCard ornate className="space-y-6 p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#008080] text-[#fffff0]">
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h1 className="text-2xl font-bold text-[#1c2526]">{t.onboarding.welcomeTitle}</h1>
                <p className="text-sm text-[#495858]">
                  {step}/4 · {t.onboarding.stepLabel}
                </p>
              </div>
            </div>
            <Badge variant="outline" className="font-mono">
              {step}/4
            </Badge>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-[#800020]/35 bg-[#fae8ec] p-4 text-sm text-[#800020]"
            >
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <p>{errorMessage}</p>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <h2 className="text-xl font-bold text-[#1c2526]">{t.onboarding.roleHeading}</h2>
              <p className="text-base text-[#495858]">{t.onboarding.roleSubheading}</p>

              <div className="grid gap-3" role="radiogroup" aria-label={t.onboarding.roleHeading}>
                {ROLE_ORDER.map((r) => {
                  const Icon = ROLE_ICONS[r];
                  const selected = role === r;
                  const roleCopy = t.onboarding.roles[r];
                  return (
                    <button
                      key={r}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setRole(r)}
                      className={cn(
                        "flex min-h-20 w-full items-start gap-4 rounded-xl border p-4 text-left transition-colors",
                        selected
                          ? "border-[#008080] bg-[#e6f3f2] ring-2 ring-[#008080]"
                          : "border-[#d6ceb0] bg-[#fffff9] hover:border-[#cfb53b]"
                      )}
                    >
                      <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#008080] text-[#fffff0]">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <span>
                        <span className="block text-lg font-bold text-[#1c2526]">
                          {roleCopy.label}
                        </span>
                        <span className="mt-0.5 block text-sm text-[#495858]">
                          {roleCopy.description}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex justify-end pt-2">
                <NouveauButton type="button" onClick={() => setStep(2)}>
                  <span>{t.onboarding.continueButton}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </NouveauButton>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <h2 className="text-xl font-bold text-[#1c2526]">{t.onboarding.profileHeading}</h2>
              <div className="space-y-1.5">
                <Label htmlFor="onboard-full-name">{t.onboarding.fullNameLabel}</Label>
                <Input
                  id="onboard-full-name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="onboard-phone">{t.onboarding.phoneLabel}</Label>
                <Input
                  id="onboard-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="onboard-language">{t.onboarding.languageLabel}</Label>
                <Select
                  id="onboard-language"
                  value={preferredLanguage}
                  onChange={(e) => {
                    const next = e.target.value as SupportedLanguage;
                    setPreferredLanguage(next);
                    setLanguage(next);
                  }}
                >
                  <option value="en">English</option>
                  <option value="hi">हिन्दी (Hindi)</option>
                  <option value="mr">मराठी (Marathi)</option>
                </Select>
              </div>

              <div className="flex justify-between pt-2">
                <NouveauButton type="button" variant="outline" onClick={() => setStep(1)}>
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  <span>{t.onboarding.backButton}</span>
                </NouveauButton>
                <NouveauButton type="button" onClick={handleNextFromStep2}>
                  <span>{t.onboarding.continueButton}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </NouveauButton>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              {role === "ELDER" && (
                <>
                  <h2 className="text-xl font-bold text-[#1c2526]">
                    {t.onboarding.elderOptionalHeading}
                  </h2>
                  <p className="text-sm text-[#495858]">{t.onboarding.elderOptionalBody}</p>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="elder-dob">{t.onboarding.dobLabel}</Label>
                      <Input
                        id="elder-dob"
                        type="date"
                        value={elderDob}
                        onChange={(e) => setElderDob(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="elder-gender">{t.onboarding.genderLabel}</Label>
                      <Input
                        id="elder-gender"
                        value={elderGender}
                        onChange={(e) => setElderGender(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="elder-address">{t.onboarding.addressLabel}</Label>
                    <Textarea
                      id="elder-address"
                      value={elderAddress}
                      onChange={(e) => setElderAddress(e.target.value)}
                    />
                  </div>
                </>
              )}

              {role === "FAMILY" && (
                <>
                  <h2 className="text-xl font-bold text-[#1c2526]">
                    {t.onboarding.familyConnectHeading}
                  </h2>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => setCreateElderNow(true)}
                      className={cn(
                        "min-h-14 rounded-xl border p-3.5 text-left text-sm font-medium",
                        createElderNow
                          ? "border-[#008080] bg-[#e6f3f2] text-[#005959]"
                          : "border-[#d6ceb0] bg-[#fffff9]"
                      )}
                    >
                      {t.onboarding.createElderNowOption}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCreateElderNow(false)}
                      className={cn(
                        "min-h-14 rounded-xl border p-3.5 text-left text-sm font-medium",
                        !createElderNow
                          ? "border-[#008080] bg-[#e6f3f2] text-[#005959]"
                          : "border-[#d6ceb0] bg-[#fffff9]"
                      )}
                    >
                      {t.onboarding.acceptLaterOption}
                    </button>
                  </div>

                  {createElderNow ? (
                    <div className="space-y-3 pt-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="family-elder-name">{t.onboarding.elderFullNameLabel}</Label>
                        <Input
                          id="family-elder-name"
                          value={elderFullName}
                          onChange={(e) => setElderFullName(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="family-relationship">
                          {t.onboarding.relationshipLabel}
                        </Label>
                        <Input
                          id="family-relationship"
                          value={familyRelationship}
                          onChange={(e) => setFamilyRelationship(e.target.value)}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-1.5 pt-2">
                      <Label htmlFor="family-invite-token">
                        {t.onboarding.invitationTokenOptionalLabel}
                      </Label>
                      <Input
                        id="family-invite-token"
                        value={invitationToken}
                        onChange={(e) => setInvitationToken(e.target.value)}
                        className="font-mono text-sm"
                      />
                    </div>
                  )}
                </>
              )}

              {role === "CARETAKER" && (
                <>
                  <h2 className="text-xl font-bold text-[#1c2526]">
                    {t.onboarding.caretakerHeading}
                  </h2>
                  <p className="text-sm text-[#495858]">{t.onboarding.caretakerBody}</p>
                  <div className="space-y-1.5">
                    <Label htmlFor="caretaker-invite-token">
                      {t.onboarding.invitationTokenOptionalLabel}
                    </Label>
                    <Input
                      id="caretaker-invite-token"
                      value={invitationToken}
                      onChange={(e) => setInvitationToken(e.target.value)}
                      className="font-mono text-sm"
                    />
                  </div>
                </>
              )}

              <div className="flex justify-between pt-2">
                <NouveauButton type="button" variant="outline" onClick={() => setStep(2)}>
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  <span>{t.onboarding.backButton}</span>
                </NouveauButton>
                <NouveauButton type="button" onClick={handleNextFromStep3}>
                  <span>{t.onboarding.reviewConsentButton}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </NouveauButton>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-5">
              <h2 className="text-xl font-bold text-[#1c2526]">{t.onboarding.reviewHeading}</h2>
              <div className="space-y-1.5 rounded-xl border border-[#d6ceb0] bg-[#fffdd0]/45 p-4 text-sm">
                <p>
                  <span className="font-bold">{t.dashboards.inviteRoleLabel}:</span> {role}
                </p>
                <p>
                  <span className="font-bold">{t.onboarding.fullNameLabel}:</span> {fullName}
                </p>
                <p>
                  <span className="font-bold">{t.onboarding.languageLabel}:</span>{" "}
                  {preferredLanguage.toUpperCase()}
                </p>
              </div>

              <label className="flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border border-[#d6ceb0] bg-[#fffff9] p-4">
                <input
                  type="checkbox"
                  checked={acceptedConsent}
                  onChange={(e) => setAcceptedConsent(e.target.checked)}
                  className="mt-1 h-5 w-5 accent-[#008080]"
                />
                <span className="text-sm text-[#1c2526]">{t.consentCheckboxLegal}</span>
              </label>

              <div className="flex justify-between pt-2">
                <NouveauButton type="button" variant="outline" onClick={() => setStep(3)}>
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  <span>{t.onboarding.backButton}</span>
                </NouveauButton>
                <NouveauButton
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleFinish()}
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {submitting ? t.onboarding.savingButton : t.onboarding.completeButton}
                  </span>
                </NouveauButton>
              </div>
            </div>
          )}
        </NouveauCard>
      </FloralFrame>
    </div>
  );
}
