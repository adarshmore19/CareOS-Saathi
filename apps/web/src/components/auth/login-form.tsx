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
import { clientEnv } from "@/lib/env";
import { useLanguage } from "@/lib/i18n/language-context";
import { isSafeRedirectPath } from "@/lib/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

const DEMO_ACCOUNTS = [
  { role: "ELDER", label: "Elder · Asha Deshmukh", email: "demo-elder@careos-saathi.example" },
  { role: "FAMILY", label: "Family · Rohan Deshmukh", email: "demo-family@careos-saathi.example" },
  {
    role: "CARETAKER",
    label: "Caretaker · Meera Kulkarni",
    email: "demo-caretaker@careos-saathi.example",
  },
  { role: "ADMIN", label: "Admin · Saathi Coordinator", email: "demo-admin@careos-saathi.example" },
] as const;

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
    setValue,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
  });

  const showDemoAccounts = clientEnv.NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS === "true";
  const demoPassword = showDemoAccounts
    ? (clientEnv.NEXT_PUBLIC_DEMO_USER_PASSWORD ?? "CareOS@Demo2026!")
    : null;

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

      {demoPassword && (
        <section
          aria-label={t.auth.demoAccountsTitle}
          className="space-y-3 rounded-xl border border-[#cfb53b]/70 bg-[#fffdd0]/60 p-4 text-sm text-[#1c2526]"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm font-bold text-[#006666]">{t.auth.demoAccountsTitle}</h2>
            <p className="text-xs text-[#495858]">
              {t.auth.demoPasswordLabel}:{" "}
              <code className="rounded bg-[#fffff9] px-1.5 py-0.5 font-mono text-xs text-[#1c2526]">
                {demoPassword}
              </code>
            </p>
          </div>
          <p className="text-xs text-[#495858]">{t.auth.demoAccountsNotice}</p>
          <ul className="space-y-2">
            {DEMO_ACCOUNTS.map((account) => (
              <li
                key={account.email}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#d6ceb0] bg-[#fffff9] px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#1c2526]">{account.label}</p>
                  <p className="truncate font-mono text-xs text-[#495858]">{account.email}</p>
                </div>
                <button
                  type="button"
                  aria-label={`${t.auth.useDemoAccountButton} ${account.label}`}
                  onClick={() => {
                    setValue("email", account.email, { shouldValidate: true });
                    setValue("password", demoPassword, { shouldValidate: true });
                  }}
                  className="min-h-9 shrink-0 rounded-lg border border-[#008080]/40 bg-[#fffff0] px-3 py-1 text-xs font-semibold text-[#006666] transition hover:bg-[#008080] hover:text-[#fffff0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#008080]"
                >
                  {t.auth.useDemoAccountButton}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </form>
  );
}
