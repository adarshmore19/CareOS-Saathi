"use client";

import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { BotanicalDivider } from "@/components/nouveau";
import { useLanguage } from "@/lib/i18n/language-context";

export function PublicFooter() {
  const { t } = useLanguage();

  return (
    <footer className="border-t border-[#d6ceb0] bg-[#fffdd0]/55">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <BotanicalDivider className="pt-0 pb-8" />

        <div className="grid gap-10 md:grid-cols-4">
          <div className="space-y-3 md:col-span-2">
            <div className="flex items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#008080] text-[#fffff0]">
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              </span>
              <p className="text-xl font-bold text-[#1c2526]">{t.brandName}</p>
            </div>
            <p className="max-w-md text-base text-[#495858]">{t.landing.footerDescription}</p>
            <p className="font-mono text-sm text-[#495858]">{t.landing.footerContact}</p>
          </div>

          <div className="space-y-3">
            <h3 className="text-base font-bold text-[#1c2526]">{t.landing.footerProductTitle}</h3>
            <ul className="space-y-2 text-base text-[#495858]">
              <li>
                <Link href="/#product" className="hover:text-[#008080] hover:underline">
                  {t.nav.product}
                </Link>
              </li>
              <li>
                <Link href="/#how-it-works" className="hover:text-[#008080] hover:underline">
                  {t.nav.howItWorks}
                </Link>
              </li>
              <li>
                <Link href="/#for-whom" className="hover:text-[#008080] hover:underline">
                  {t.nav.forFamilies}
                </Link>
              </li>
              <li>
                <Link href="/#about" className="hover:text-[#008080] hover:underline">
                  {t.nav.about}
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <h3 className="text-base font-bold text-[#1c2526]">
              {t.landing.footerGovernanceTitle}
            </h3>
            <ul className="space-y-2 text-base text-[#495858]">
              <li>
                <Link href="/privacy" className="hover:text-[#008080] hover:underline">
                  {t.landing.footerPrivacy}
                </Link>
              </li>
              <li>
                <Link href="/terms" className="hover:text-[#008080] hover:underline">
                  {t.landing.footerTerms}
                </Link>
              </li>
              <li>
                <Link href="/accessibility" className="hover:text-[#008080] hover:underline">
                  {t.landing.footerAccessibility}
                </Link>
              </li>
              <li>
                <Link href="/login" className="hover:text-[#008080] hover:underline">
                  {t.nav.signIn}
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 border-t border-[#d6ceb0] pt-6 text-sm text-[#495858]">
          <p>{t.legalNote}</p>
        </div>
      </div>
    </footer>
  );
}
