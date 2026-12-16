"use client";

import Link from "next/link";
import { ArrowLeft, Construction } from "lucide-react";
import { NAV_SECTION_ICONS } from "@/components/layout/nav-icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useLanguage } from "@/lib/i18n/language-context";
import type { NavSectionId } from "@/lib/navigation";

interface SectionPlaceholderProps {
  sectionId: NavSectionId;
  title: string;
  description: string;
  plannedPhase: string;
  scopeSummary: string;
}

export function SectionPlaceholder({
  sectionId,
  title,
  description,
  plannedPhase,
  scopeSummary,
}: SectionPlaceholderProps) {
  const Icon = NAV_SECTION_ICONS[sectionId];
  const { t } = useLanguage();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#cfb53b]/60 bg-[#fffdd0] text-[#008080]">
            <Icon className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-[#1c2526]">{title}</h1>
            <p className="text-base text-[#495858]">{description}</p>
          </div>
        </div>
        <Badge variant="outline">{plannedPhase}</Badge>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2.5">
            <Construction className="h-5 w-5 text-[#008080]" aria-hidden="true" />
            <span>{t.dashboards.placeholderBannerTitle}</span>
          </CardTitle>
          <CardDescription>{t.dashboards.placeholderBannerBody}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="rounded-xl border border-[#d6ceb0] bg-[#fffff0] p-4 text-base text-[#1c2526]">
            <p className="font-bold">{t.dashboards.plannedScopeTitle}</p>
            <p className="mt-1 text-[#495858]">{scopeSummary}</p>
          </div>

          <Button asChild variant="outline">
            <Link href="/dashboard">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>{t.common.backToDashboard}</span>
            </Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
