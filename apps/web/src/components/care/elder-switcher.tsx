"use client";

import { Info } from "lucide-react";
import type { ElderProfile } from "@careos-saathi/shared-types";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/lib/i18n/language-context";

interface ElderSwitcherProps {
  elders: ElderProfile[];
  selectedElderId: string | null;
  onSelect: (elderId: string) => void;
}

export function ElderSwitcher({ elders, selectedElderId, onSelect }: ElderSwitcherProps) {
  const { t } = useLanguage();
  const active = elders.find((e) => e.id === selectedElderId) ?? elders[0] ?? null;

  return (
    <div className="space-y-3">
      {elders.length > 0 && active && (
        <div className="flex flex-wrap items-end justify-between gap-4 rounded-xl border border-[#d6ceb0] bg-[#fffdd0]/60 p-4">
          <div className="min-w-56 flex-1 space-y-1.5">
            <Label htmlFor="care-active-elder-select">{t.care.activeElderLabel}</Label>
            <select
              id="care-active-elder-select"
              value={active.id}
              onChange={(e) => onSelect(e.target.value)}
              className="flex min-h-11 w-full rounded-xl border border-[#d6ceb0] bg-[#fffff9] px-3 py-2 text-base text-[#1c2526] focus-visible:border-[#008080] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#008080]"
            >
              {elders.map((elder) => (
                <option key={elder.id} value={elder.id}>
                  {elder.fullName}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="default">{active.accessRole ?? "CARE_CIRCLE"}</Badge>
            <Badge variant="outline">{active.permissionLevel ?? "VIEW_ONLY"}</Badge>
          </div>
        </div>
      )}

      <div
        role="note"
        className="flex items-start gap-2.5 rounded-xl border border-[#cfb53b]/60 bg-[#fffff0] p-3.5 text-sm text-[#495858]"
      >
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#008080]" aria-hidden="true" />
        <p>{t.care.nonClinicalNotice}</p>
      </div>
    </div>
  );
}
