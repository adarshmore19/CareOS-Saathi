"use client";

import { useState } from "react";
import { Menu, ShieldCheck } from "lucide-react";
import { SidebarNav } from "@/components/layout/sidebar-nav";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useLanguage } from "@/lib/i18n/language-context";

export function MobileNav() {
  const [open, setOpen] = useState(false);
  const { t } = useLanguage();

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="outline" size="icon" className="lg:hidden" aria-label={t.common.openMenu}>
          <Menu className="h-6 w-6" aria-hidden="true" />
        </Button>
      </SheetTrigger>
      <SheetContent aria-label="Mobile navigation">
        <div className="mb-6 flex items-center gap-3 pr-10">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#cfb53b] bg-[#008080] text-[#fffff0]">
            <ShieldCheck className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <SheetTitle className="text-lg font-bold text-[#1c2526]">{t.brandName}</SheetTitle>
            <SheetDescription className="text-sm text-[#495858]">{t.tagline}</SheetDescription>
          </div>
        </div>
        <SidebarNav onNavigate={() => setOpen(false)} />
      </SheetContent>
    </Sheet>
  );
}
