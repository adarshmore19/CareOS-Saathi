"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { ElderModeToggle } from "@/components/common/elder-mode-toggle";
import { LanguageSelector } from "@/components/common/language-selector";
import { MobileNav } from "@/components/layout/mobile-nav";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { exitDemoMode, isDemoModeActive } from "@/demo";
import { useLanguage } from "@/lib/i18n/language-context";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export function SiteHeader() {
  const router = useRouter();
  const { t } = useLanguage();

  async function handleSignOut() {
    if (isDemoModeActive()) {
      exitDemoMode();
      router.push("/login");
      router.refresh();
      return;
    }
    const supabase = createSupabaseBrowserClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-30 flex min-h-18 items-center justify-between gap-4 border-b border-[#d6ceb0] bg-[#fffff0]/95 px-4 py-3 backdrop-blur-xs sm:px-6 lg:px-8">
      <div className="flex items-center gap-3">
        <MobileNav />
        <div>
          <Link href="/" className="text-lg font-bold text-[#1c2526] lg:hidden">
            {t.brandName}
          </Link>
          <p className="hidden text-base font-medium text-[#495858] lg:block">{t.tagline}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
        <ElderModeToggle />
        <LanguageSelector persistToProfile />
        <Badge variant="outline" className="hidden sm:inline-flex">
          {t.common.phase1Badge}
        </Badge>
        <Button variant="outline" size="sm" onClick={() => void handleSignOut()}>
          <LogOut className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">{t.nav.signOut}</span>
        </Button>
      </div>
    </header>
  );
}
