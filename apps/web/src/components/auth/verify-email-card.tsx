"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, MailCheck, RefreshCw } from "lucide-react";
import { NouveauButton } from "@/components/nouveau";
import { useLanguage } from "@/lib/i18n/language-context";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export function VerifyEmailCard() {
  const searchParams = useSearchParams();
  const { t } = useLanguage();
  const email = searchParams.get("email") ?? "";
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function handleResend() {
    if (!email) {
      setStatusMessage(t.auth.verifySubtitle);
      return;
    }
    setSending(true);
    setStatusMessage(null);
    try {
      const supabase = createSupabaseBrowserClient();
      const origin = typeof window !== "undefined" ? window.location.origin : "";
      const { error } = await supabase.auth.resend({
        type: "signup",
        email,
        options: {
          emailRedirectTo: origin ? `${origin}/auth/callback?next=/onboarding` : undefined,
        },
      });
      if (error) {
        setStatusMessage(error.message);
      } else {
        setStatusMessage(t.auth.verifySentTitle);
      }
    } catch {
      setStatusMessage(t.auth.authServiceUnavailableError);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3 rounded-xl border border-[#008080]/30 bg-[#e6f3f2] p-4 text-base text-[#005959]">
        <MailCheck className="mt-0.5 h-6 w-6 shrink-0" aria-hidden="true" />
        <div className="space-y-1">
          <p className="font-bold">{t.auth.verifySentTitle}</p>
          <p className="text-sm">
            {email ? `${email} — ` : ""}
            {t.auth.verifySubtitle}
          </p>
        </div>
      </div>

      {statusMessage && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-[#808000]/35 bg-[#f4f6dc] p-3.5 text-sm text-[#3d4300]"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>{statusMessage}</p>
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row">
        {email && (
          <NouveauButton
            type="button"
            variant="secondary"
            onClick={() => void handleResend()}
            disabled={sending}
            className="flex-1"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>{sending ? t.auth.verifySendingButton : t.auth.verifyResendButton}</span>
          </NouveauButton>
        )}
        <NouveauButton asChild className="flex-1">
          <Link href="/login">{t.auth.continueToSignIn}</Link>
        </NouveauButton>
      </div>
    </div>
  );
}
