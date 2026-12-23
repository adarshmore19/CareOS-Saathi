"use client";

import { Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useElderMode } from "@/lib/accessibility/elder-mode-context";
import { useLanguage } from "@/lib/i18n/language-context";
import { cn } from "@/lib/utils";

interface ElderModeToggleProps {
  className?: string;
}

export function ElderModeToggle({ className }: ElderModeToggleProps) {
  const { isElderMode, toggleElderMode } = useElderMode();
  const { t } = useLanguage();

  return (
    <Button
      type="button"
      size="sm"
      variant={isElderMode ? "default" : "outline"}
      aria-pressed={isElderMode}
      aria-label={t.elderMode.ariaLabel}
      title={t.elderMode.ariaLabel}
      data-testid="elder-mode-toggle"
      onClick={toggleElderMode}
      className={cn(
        "min-h-11 shrink-0 gap-2 border-2 font-semibold transition-colors",
        isElderMode
          ? "border-[#cfb53b] bg-[#008080] text-[#fffff0] hover:bg-[#006666]"
          : "border-[#008080]/55 bg-[#fffdd0]/70 text-[#005f5f] hover:bg-[#fffdd0]",
        className
      )}
    >
      <Eye className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{isElderMode ? t.elderMode.labelOn : t.elderMode.labelOff}</span>
    </Button>
  );
}
