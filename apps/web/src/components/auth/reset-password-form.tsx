"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, CheckCircle2, KeyRound } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { NouveauButton } from "@/components/nouveau";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/lib/i18n/language-context";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

interface ResetValues {
  password: string;
  confirmPassword: string;
}

export function ResetPasswordForm() {
  const router = useRouter();
  const { t } = useLanguage();
  const [serverError, setServerError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const resetSchema = useMemo(
    () =>
      z
        .object({
          password: z
            .string()
            .min(8, t.auth.validation.passwordMin)
            .regex(/[A-Za-z]/, t.auth.validation.passwordLetter)
            .regex(/[0-9]/, t.auth.validation.passwordNumber),
          confirmPassword: z.string().min(8, t.auth.validation.confirmMin),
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
  } = useForm<ResetValues>({
    resolver: zodResolver(resetSchema),
  });

  async function onSubmit(values: ResetValues) {
    setServerError(null);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.updateUser({
        password: values.password,
      });

      if (error) {
        setServerError(error.message);
        return;
      }

      setSuccess(true);
      setTimeout(() => {
        router.push("/dashboard");
      }, 1200);
    } catch {
      setServerError(t.auth.authServiceUnavailableError);
    }
  }

  if (success) {
    return (
      <div
        role="status"
        className="flex items-start gap-2.5 rounded-xl border border-[#808000]/40 bg-[#f4f6dc] p-4 text-sm text-[#3d4300]"
      >
        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        <p>{t.auth.passwordUpdatedMessage}</p>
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
        <Label htmlFor="reset-password">{t.auth.newPasswordLabel}</Label>
        <Input
          id="reset-password"
          type="password"
          autoComplete="new-password"
          aria-invalid={Boolean(errors.password)}
          aria-describedby={errors.password ? "reset-password-error" : undefined}
          {...register("password")}
        />
        {errors.password && (
          <p id="reset-password-error" className="text-sm text-[#800020]">
            {errors.password.message}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="reset-confirm-password">{t.auth.confirmPasswordLabel}</Label>
        <Input
          id="reset-confirm-password"
          type="password"
          autoComplete="new-password"
          aria-invalid={Boolean(errors.confirmPassword)}
          aria-describedby={errors.confirmPassword ? "reset-confirm-password-error" : undefined}
          {...register("confirmPassword")}
        />
        {errors.confirmPassword && (
          <p id="reset-confirm-password-error" className="text-sm text-[#800020]">
            {errors.confirmPassword.message}
          </p>
        )}
      </div>

      <NouveauButton type="submit" disabled={isSubmitting} className="w-full">
        <KeyRound className="h-4 w-4" aria-hidden="true" />
        <span>{isSubmitting ? t.auth.updatingPasswordButton : t.auth.updatePasswordButton}</span>
      </NouveauButton>
    </form>
  );
}
