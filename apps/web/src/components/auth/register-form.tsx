"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, UserPlus } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { NouveauButton } from "@/components/nouveau";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/lib/i18n/language-context";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

interface RegisterFormValues {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
  acceptedTerms: boolean;
}

export function RegisterForm() {
  const router = useRouter();
  const { t } = useLanguage();
  const [serverError, setServerError] = useState<string | null>(null);

  const registerSchema = useMemo(
    () =>
      z
        .object({
          fullName: z.string().trim().min(2, t.auth.validation.fullNameRequired),
          email: z.string().email(t.auth.validation.emailInvalid),
          password: z
            .string()
            .min(8, t.auth.validation.passwordMin)
            .regex(/[A-Za-z]/, t.auth.validation.passwordLetter)
            .regex(/[0-9]/, t.auth.validation.passwordNumber),
          confirmPassword: z.string().min(8, t.auth.validation.confirmMin),
          acceptedTerms: z.boolean().refine((val) => val === true, {
            message: t.auth.validation.termsRequired,
          }),
        })
        .refine((data) => data.password === data.confirmPassword, {
          message: t.auth.validation.passwordMismatch,
          path: ["confirmPassword"],
        }),
    [t]
  );

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      acceptedTerms: false,
    },
  });

  async function onSubmit(values: RegisterFormValues) {
    setServerError(null);
    try {
      const supabase = createSupabaseBrowserClient();
      const origin = typeof window !== "undefined" ? window.location.origin : "";
      const { data, error } = await supabase.auth.signUp({
        email: values.email.trim(),
        password: values.password,
        options: {
          emailRedirectTo: origin ? `${origin}/auth/callback?next=/onboarding` : undefined,
          data: {
            full_name: values.fullName.trim(),
          },
        },
      });

      if (error) {
        setServerError(error.message);
        return;
      }

      if (data.session) {
        router.push("/onboarding");
        router.refresh();
        return;
      }

      router.push(`/verify-email?email=${encodeURIComponent(values.email.trim())}`);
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
        <Label htmlFor="register-full-name">{t.auth.fullNameLabel}</Label>
        <Input
          id="register-full-name"
          autoComplete="name"
          aria-invalid={Boolean(errors.fullName)}
          aria-describedby={errors.fullName ? "register-full-name-error" : undefined}
          {...register("fullName")}
        />
        {errors.fullName && (
          <p id="register-full-name-error" className="text-sm text-[#800020]">
            {errors.fullName.message}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="register-email">{t.auth.emailLabel}</Label>
        <Input
          id="register-email"
          type="email"
          autoComplete="email"
          aria-invalid={Boolean(errors.email)}
          aria-describedby={errors.email ? "register-email-error" : undefined}
          {...register("email")}
        />
        {errors.email && (
          <p id="register-email-error" className="text-sm text-[#800020]">
            {errors.email.message}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="register-password">{t.auth.passwordLabel}</Label>
        <Input
          id="register-password"
          type="password"
          autoComplete="new-password"
          aria-invalid={Boolean(errors.password)}
          aria-describedby={errors.password ? "register-password-error" : undefined}
          {...register("password")}
        />
        {errors.password && (
          <p id="register-password-error" className="text-sm text-[#800020]">
            {errors.password.message}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="register-confirm-password">{t.auth.confirmPasswordLabel}</Label>
        <Input
          id="register-confirm-password"
          type="password"
          autoComplete="new-password"
          aria-invalid={Boolean(errors.confirmPassword)}
          aria-describedby={errors.confirmPassword ? "register-confirm-password-error" : undefined}
          {...register("confirmPassword")}
        />
        {errors.confirmPassword && (
          <p id="register-confirm-password-error" className="text-sm text-[#800020]">
            {errors.confirmPassword.message}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-[#d6ceb0] bg-[#fffdd0]/40 p-3.5">
          <input
            type="checkbox"
            className="mt-1 h-5 w-5 rounded border-[#008080] accent-[#008080]"
            aria-invalid={Boolean(errors.acceptedTerms)}
            aria-describedby={errors.acceptedTerms ? "register-terms-error" : undefined}
            {...register("acceptedTerms")}
          />
          <span className="text-sm text-[#1c2526]">
            {t.registerTermsLegal}{" "}
            <Link href="/terms" className="font-medium text-[#006666] underline">
              {t.landing.footerTerms}
            </Link>{" "}
            ·{" "}
            <Link href="/privacy" className="font-medium text-[#006666] underline">
              {t.landing.footerPrivacy}
            </Link>
          </span>
        </label>
        {errors.acceptedTerms && (
          <p id="register-terms-error" className="text-sm text-[#800020]">
            {errors.acceptedTerms.message}
          </p>
        )}
      </div>

      <NouveauButton type="submit" disabled={isSubmitting} className="w-full">
        <UserPlus className="h-4 w-4" aria-hidden="true" />
        <span>{isSubmitting ? t.auth.creatingAccountButton : t.auth.createAccountButton}</span>
      </NouveauButton>

      <p className="text-center text-sm text-[#495858]">
        {t.auth.alreadyRegisteredPrompt}{" "}
        <Link href="/login" className="font-medium text-[#006666] hover:underline">
          {t.nav.signIn}
        </Link>
      </p>
    </form>
  );
}
