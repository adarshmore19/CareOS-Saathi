"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, CheckCircle2, Mail } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { NouveauButton } from "@/components/nouveau";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/lib/i18n/language-context";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

interface ForgotValues {
  email: string;
}

export function ForgotPasswordForm() {
  const { t } = useLanguage();
  const [submitted, setSubmitted] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const forgotSchema = useMemo(
    () =>
      z.object({
        email: z.string().email(t.auth.validation.emailInvalid),
      }),
    [t]
  );

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotValues>({
    resolver: zodResolver(forgotSchema),
  });

  async function onSubmit(values: ForgotValues) {
    setServerError(null);
    try {
      const supabase = createSupabaseBrowserClient();
      const origin = typeof window !== "undefined" ? window.location.origin : "";
      const { error } = await supabase.auth.resetPasswordForEmail(values.email.trim(), {
        redirectTo: origin ? `${origin}/reset-password` : undefined,
      });
      if (error) {
        setServerError(error.message);
        return;
      }
      setSubmitted(true);
    } catch {
      setServerError(t.auth.authServiceUnavailableError);
    }
  }

  if (submitted) {
    return (
      <div className="space-y-4">
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-[#808000]/40 bg-[#f4f6dc] p-4 text-sm text-[#3d4300]"
        >
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <p>{t.auth.resetSentMessage}</p>
        </div>
        <Link
          href="/login"
          className="block text-center text-sm font-medium text-[#006666] hover:underline"
        >
          {t.auth.backToSignIn}
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
      {serverError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-[#800020]/35 bg-[#fae8ec] p-4 text-sm text-[#800020]"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <p>{serverError}</p>
        </div>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="forgot-email">{t.auth.emailLabel}</Label>
        <Input
          id="forgot-email"
          type="email"
          autoComplete="email"
          aria-invalid={Boolean(errors.email)}
          aria-describedby={errors.email ? "forgot-email-error" : undefined}
          {...register("email")}
        />
        {errors.email && (
          <p id="forgot-email-error" className="text-sm text-[#800020]">
            {errors.email.message}
          </p>
        )}
      </div>

      <NouveauButton type="submit" disabled={isSubmitting} className="w-full">
        <Mail className="h-4 w-4" aria-hidden="true" />
        <span>{isSubmitting ? t.auth.sendingResetButton : t.auth.sendResetButton}</span>
      </NouveauButton>

      <p className="text-center text-sm text-[#495858]">
        {t.auth.rememberedPasswordPrompt}{" "}
        <Link href="/login" className="font-medium text-[#006666] hover:underline">
          {t.nav.signIn}
        </Link>
      </p>
    </form>
  );
}
