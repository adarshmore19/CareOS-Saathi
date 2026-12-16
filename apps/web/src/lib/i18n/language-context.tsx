"use client";

import * as React from "react";
import type { SupportedLanguage } from "@careos-saathi/shared-types";
import { TRANSLATIONS, type TranslationDictionary } from "@/lib/i18n/dictionaries";

interface LanguageContextValue {
  language: SupportedLanguage;
  setLanguage: (lang: SupportedLanguage) => void;
  t: TranslationDictionary;
}

const LanguageContext = React.createContext<LanguageContextValue>({
  language: "en",
  setLanguage: () => {},
  t: TRANSLATIONS.en,
});

function readLanguageCookie(): SupportedLanguage | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(/(?:^|;\s*)careos_lang=(en|hi|mr)/);
  return (match?.[1] as SupportedLanguage | undefined) ?? null;
}

export function LanguageProvider({
  children,
  initialLanguage = "en",
}: {
  children: React.ReactNode;
  initialLanguage?: SupportedLanguage;
}) {
  const [language, setLanguageState] = React.useState<SupportedLanguage>(initialLanguage);

  React.useEffect(() => {
    const saved = readLanguageCookie();
    if (saved && saved !== language) {
      setLanguageState(saved);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setLanguage = React.useCallback((next: SupportedLanguage) => {
    setLanguageState(next);
    if (typeof document !== "undefined") {
      document.cookie = `careos_lang=${next}; path=/; max-age=31536000; SameSite=Lax`;
      document.documentElement.lang = next;
    }
  }, []);

  const value = React.useMemo(
    () => ({
      language,
      setLanguage,
      t: TRANSLATIONS[language],
    }),
    [language, setLanguage]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  return React.useContext(LanguageContext);
}
