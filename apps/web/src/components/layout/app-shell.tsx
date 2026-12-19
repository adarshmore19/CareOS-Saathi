"use client";

import * as React from "react";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { DemoModeBar } from "@/components/demo/demo-mode-bar";
import { SidebarNav } from "@/components/layout/sidebar-nav";
import { SiteHeader } from "@/components/layout/site-header";
import { useLanguage } from "@/lib/i18n/language-context";

interface AppShellProps {
  children: React.ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const { t } = useLanguage();

  return (
    <div className="min-h-screen bg-[#fffff0] text-[#1c2526]">
      <DemoModeBar />
      <div className="flex min-h-screen">
        <aside
          aria-label="Workspace sidebar"
          className="hidden w-72 shrink-0 flex-col border-r border-[#d6ceb0] bg-[#fffdd0]/45 p-6 lg:flex"
        >
          <Link href="/" className="mb-8 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#cfb53b] bg-[#008080] text-[#fffff0]">
              <ShieldCheck className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xl font-bold tracking-tight text-[#1c2526]">{t.brandName}</p>
              <p className="text-sm text-[#495858]">{t.tagline}</p>
            </div>
          </Link>

          <SidebarNav />

          <div className="mt-6 rounded-xl border border-[#d6ceb0] bg-[#fffff0] p-4 text-sm text-[#495858]">
            <p className="font-bold text-[#1c2526]">{t.common.phase1Badge}</p>
            <p className="mt-1">{t.common.phase1SidebarNote}</p>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <SiteHeader />
          <main id="main-content" tabIndex={-1} className="flex-1 p-4 sm:p-6 lg:p-8">
            <div className="mx-auto max-w-6xl">{children}</div>
          </main>
        </div>
      </div>
    </div>
  );
}
