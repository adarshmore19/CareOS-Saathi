"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { ElderModeToggle } from "@/components/common/elder-mode-toggle";
import { LanguageSelector } from "@/components/common/language-selector";
import { FloralFrame, NouveauCard } from "@/components/nouveau";
import { useLanguage } from "@/lib/i18n/language-context";

type AuthScreenKey = "login" | "register" | "forgot" | "reset" | "verify";

interface AuthShellProps {
  screen?: AuthScreenKey;
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
  belowContent?: React.ReactNode;
}

export function AuthShell({ screen, title, subtitle, children, belowContent }: AuthShellProps) {
  const { t } = useLanguage();

  const resolvedTitle =
    screen === "login"
      ? t.auth.loginTitle
      : screen === "register"
        ? t.auth.registerTitle
        : screen === "forgot"
          ? t.auth.forgotTitle
          : screen === "reset"
            ? t.auth.resetTitle
            : screen === "verify"
              ? t.auth.verifyTitle
              : (title ?? "");

  const resolvedSubtitle =
    screen === "login"
      ? t.auth.loginSubtitle
      : screen === "register"
        ? t.auth.registerSubtitle
        : screen === "forgot"
          ? t.auth.forgotSubtitle
          : screen === "reset"
            ? t.auth.resetSubtitle
            : screen === "verify"
              ? t.auth.verifySubtitle
              : (subtitle ?? "");

  return (
    <div className="min-h-screen bg-[#fffff0] text-[#1c2526]">
      <header className="border-b border-[#d6ceb0] bg-[#fffff0]/95">
        <div className="mx-auto flex min-h-18 max-w-5xl items-center justify-between px-4 py-3 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#cfb53b] bg-[#008080] text-[#fffff0]">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="text-xl font-bold text-[#1c2526]">{t.brandName}</span>
          </Link>
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            <ElderModeToggle />
            <LanguageSelector />
            <Link
              href="/"
              className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-[#006666] hover:underline"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>{t.common.home}</span>
            </Link>
          </div>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
        <div className="mx-auto max-w-xl">
          <FloralFrame>
            <NouveauCard ornate className="p-6 sm:p-8">
              <div className="mb-6 space-y-2">
                <h1 className="text-3xl font-bold text-[#1c2526]">{resolvedTitle}</h1>
                <p className="text-base text-[#495858]">{resolvedSubtitle}</p>
              </div>
              {children}
            </NouveauCard>
          </FloralFrame>
        </div>
        {belowContent && <div className="mt-10">{belowContent}</div>}
      </main>
    </div>
  );
}
