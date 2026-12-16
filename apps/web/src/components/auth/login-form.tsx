"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, LogIn } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { NouveauButton } from "@/components/nouveau";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/lib/i18n/language-context";
import { isSafeRedirectPath } from "@/lib/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

interface LoginFormValues {
  email: string;
  password: string;
}

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { t } = useLanguage();
  const [serverError, setServerError] = useState<string | null>(
    searchParams.get("error") === "invalid_or_expired_link" ? t.auth.invalidCallbackError : null
  );

  const loginSchema = useMemo(
    () =>
      z.object({
        email: z.string().email(t.auth.validation.emailInvalid),
        password: z.string().min(8, t.auth.validation.passwordMin),
      }),
    [t]
  );

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
  });

  async function onSubmit(values: LoginFormValues) {
    setServerError(null);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: values.email.trim(),
        password: values.password,
      });

      if (error) {
        if (error.message.toLowerCase().includes("email not confirmed")) {
          setServerError(t.auth.emailNotConfirmedError);
          return;
        }
        setServerError(t.auth.invalidCredentialsError);
        return;
      }

      const nextPath = isSafeRedirectPath(searchParams.get("next"));
      router.push(nextPath);
      router.refresh();
    } catch {
      setServerError(t.auth.authServiceUnavailableError);
    }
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
        <Label htmlFor="login-email">{t.auth.emailLabel}</Label>
        <Input
          id="login-email"
          type="email"
          autoComplete="email"
          aria-invalid={Boolean(errors.email)}
          aria-describedby={errors.email ? "login-email-error" : undefined}
          {...register("email")}
        />
        {errors.email && (
          <p id="login-email-error" className="text-sm text-[#800020]">
            {errors.email.message}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label htmlFor="login-password">{t.auth.passwordLabel}</Label>
          <Link
            href="/forgot-password"
            className="text-sm font-medium text-[#006666] hover:underline"
          >
            {t.auth.forgotPasswordLink}
          </Link>
        </div>
        <Input
          id="login-password"
          type="password"
          autoComplete="current-password"
          aria-invalid={Boolean(errors.password)}
          aria-describedby={errors.password ? "login-password-error" : undefined}
          {...register("password")}
        />
        {errors.password && (
          <p id="login-password-error" className="text-sm text-[#800020]">
            {errors.password.message}
          </p>
        )}
      </div>

      <NouveauButton type="submit" disabled={isSubmitting} className="w-full">
        <LogIn className="h-4 w-4" aria-hidden="true" />
        <span>{isSubmitting ? t.auth.signingInButton : t.auth.signInButton}</span>
      </NouveauButton>

      <p className="text-center text-sm text-[#495858]">
        {t.auth.newHerePrompt}{" "}
        <Link href="/register" className="font-medium text-[#006666] hover:underline">
          {t.auth.createAccountLink}
        </Link>
      </p>
    </form>
  );
}
