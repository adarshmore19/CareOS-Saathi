"use client";

import { Languages } from "lucide-react";
import type { SupportedLanguage } from "@careos-saathi/shared-types";
import { DEMO_ACCESS_TOKEN, isDemoModeActive } from "@/demo";
import { LANGUAGE_OPTIONS } from "@/lib/i18n/dictionaries";
import { useLanguage } from "@/lib/i18n/language-context";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { identityService } from "@/services/identity.service";
import { cn } from "@/lib/utils";

interface LanguageSelectorProps {
  className?: string;
  persistToProfile?: boolean;
}

export function LanguageSelector({ className, persistToProfile = false }: LanguageSelectorProps) {
  const { language, setLanguage, t } = useLanguage();

  async function handleChange(nextLanguage: SupportedLanguage) {
    setLanguage(nextLanguage);
    if (!persistToProfile) return;

    try {
      if (isDemoModeActive()) {
        await identityService.updateMyProfile(
          { preferredLanguage: nextLanguage },
          DEMO_ACCESS_TOKEN
        );
        return;
      }
      const supabase = createSupabaseBrowserClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (session?.access_token) {
        await identityService.updateMyProfile(
          { preferredLanguage: nextLanguage },
          session.access_token
        );
      }
    } catch {
      // Cookie persistence already succeeded; avoid interrupting UI if profile is not yet onboarded.
    }
  }

  return (
    <div className={cn("inline-flex items-center gap-2", className)}>
      <Languages className="h-4 w-4 shrink-0 text-[#008080]" aria-hidden="true" />
      <label htmlFor="careos-language-select" className="sr-only">
        {t.languageLabel}
      </label>
      <select
        id="careos-language-select"
        aria-label={t.languageLabel}
        value={language}
        onChange={(e) => void handleChange(e.target.value as SupportedLanguage)}
        className="min-h-11 rounded-xl border border-[#d6ceb0] bg-[#fffff9] px-3 py-1.5 text-sm font-medium text-[#1c2526] focus-visible:border-[#008080] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#008080]"
      >
        {LANGUAGE_OPTIONS.map((option) => (
          <option key={option.code} value={option.code}>
            {option.nativeLabel}
          </option>
        ))}
      </select>
    </div>
  );
}
