import type { SupportedLanguage } from "@careos-saathi/shared-types";
import { EN_DICTIONARY } from "@/lib/i18n/en";
import { HI_DICTIONARY } from "@/lib/i18n/hi";
import { MR_DICTIONARY } from "@/lib/i18n/mr";
import type { TranslationDictionary } from "@/lib/i18n/types";

export type { TranslationDictionary };

export const TRANSLATIONS: Record<SupportedLanguage, TranslationDictionary> = {
  en: EN_DICTIONARY,
  hi: HI_DICTIONARY,
  mr: MR_DICTIONARY,
};

export const LANGUAGE_OPTIONS: readonly { code: SupportedLanguage; nativeLabel: string }[] = [
  { code: "en", nativeLabel: "English" },
  { code: "hi", nativeLabel: "हिन्दी" },
  { code: "mr", nativeLabel: "मराठी" },
];
