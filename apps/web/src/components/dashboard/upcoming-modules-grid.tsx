"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { NAV_SECTION_ICONS } from "@/components/layout/nav-icons";
import { NouveauCard } from "@/components/nouveau";
import { Badge } from "@/components/ui/badge";
import { useLanguage } from "@/lib/i18n/language-context";
import { PRIMARY_NAV_ITEMS } from "@/lib/navigation";

const UPCOMING_IDS = new Set(["my-care", "medications", "documents", "schemes", "applications"]);

export function UpcomingModulesGrid({ title }: { title?: string }) {
  const { t } = useLanguage();
  const items = PRIMARY_NAV_ITEMS.filter((item) => UPCOMING_IDS.has(item.id));

  return (
    <section aria-labelledby="upcoming-modules-heading" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="upcoming-modules-heading" className="text-xl font-bold text-[#1c2526]">
          {title ?? t.dashboards.upcomingModules}
        </h2>
        <p className="text-sm text-[#495858]">{t.dashboards.upcomingSubtitle}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => {
          const Icon = NAV_SECTION_ICONS[item.id];
          return (
            <NouveauCard key={item.id} className="flex flex-col justify-between p-5">
              <div>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#fffdd0] text-[#008080]">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <Badge variant="outline">{item.plannedPhase}</Badge>
                </div>
                <h3 className="text-lg font-bold text-[#1c2526]">{t.nav[item.labelKey]}</h3>
                <p className="mt-1 text-sm text-[#495858]">{item.description}</p>
              </div>
              <Link
                href={item.href}
                className="mt-4 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-[#006666] hover:underline"
              >
                <span>{t.dashboards.viewModuleStatus}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </NouveauCard>
          );
        })}
      </div>
    </section>
  );
}
