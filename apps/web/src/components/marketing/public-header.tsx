"use client";

import { useState } from "react";
import Link from "next/link";
import { Menu, ShieldCheck } from "lucide-react";
import { ElderModeToggle } from "@/components/common/elder-mode-toggle";
import { LanguageSelector } from "@/components/common/language-selector";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useLanguage } from "@/lib/i18n/language-context";

interface PublicHeaderProps {
  isAuthenticated?: boolean;
}

export function PublicHeader({ isAuthenticated = false }: PublicHeaderProps) {
  const [open, setOpen] = useState(false);
  const { t } = useLanguage();

  const navLinks = [
    { href: "/#product", label: t.nav.product },
    { href: "/#how-it-works", label: t.nav.howItWorks },
    { href: "/#images", label: t.nav.images },
    { href: "/#for-whom", label: t.nav.forFamilies },
    { href: "/#about", label: t.nav.about },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-[#d6ceb0] bg-[#fffff0]/95 backdrop-blur-xs">
      <div className="mx-auto flex min-h-20 max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-3 rounded-xl py-1">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#cfb53b] bg-[#008080] text-[#fffff0]">
            <ShieldCheck className="h-6 w-6" aria-hidden="true" />
          </span>
          <span>
            <span className="block text-xl font-bold tracking-tight text-[#1c2526]">
              {t.brandName}
            </span>
            <span className="hidden text-xs font-medium text-[#495858] sm:block">{t.tagline}</span>
          </span>
        </Link>

        <nav aria-label="Public navigation" className="hidden items-center gap-4 xl:gap-6 lg:flex">
          {navLinks.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="min-h-11 inline-flex items-center whitespace-nowrap text-base font-medium text-[#1c2526] transition-colors hover:text-[#008080]"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-2 lg:flex">
          <ElderModeToggle />
          <LanguageSelector />
          {isAuthenticated ? (
            <Button asChild>
              <Link href="/dashboard">{t.nav.dashboard}</Link>
            </Button>
          ) : (
            <>
              <Button asChild variant="outline">
                <Link href="/demo">{t.nav.demo}</Link>
              </Button>
              <Button asChild>
                <Link href="/register">{t.nav.getStarted}</Link>
              </Button>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 lg:hidden">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="outline" size="icon" aria-label={t.common.openMenu}>
                <Menu className="h-6 w-6" aria-hidden="true" />
              </Button>
            </SheetTrigger>
            <SheetContent aria-label="Mobile menu">
              <div className="mb-6 pr-10">
                <SheetTitle className="text-xl font-bold text-[#1c2526]">{t.brandName}</SheetTitle>
                <SheetDescription className="text-sm text-[#495858]">{t.tagline}</SheetDescription>
              </div>
              <nav aria-label="Mobile navigation" className="flex flex-col gap-2">
                {navLinks.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setOpen(false)}
                    className="flex min-h-11 items-center rounded-xl px-3 text-base font-medium text-[#1c2526] hover:bg-[#fffdd0]"
                  >
                    {item.label}
                  </Link>
                ))}
              </nav>
              <div className="mt-6 space-y-4 border-t border-[#d6ceb0] pt-6">
                <div className="flex flex-wrap items-center gap-2">
                  <ElderModeToggle />
                  <LanguageSelector />
                </div>
                <div className="flex flex-col gap-2.5">
                  {isAuthenticated ? (
                    <Button asChild onClick={() => setOpen(false)}>
                      <Link href="/dashboard">{t.nav.dashboard}</Link>
                    </Button>
                  ) : (
                    <>
                      <Button asChild variant="outline" onClick={() => setOpen(false)}>
                        <Link href="/demo">{t.nav.demo}</Link>
                      </Button>
                      <Button asChild onClick={() => setOpen(false)}>
                        <Link href="/register">{t.nav.getStarted}</Link>
                      </Button>
                    </>
                  )}
                </div>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
