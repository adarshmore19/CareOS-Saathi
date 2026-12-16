"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV_SECTION_ICONS } from "@/components/layout/nav-icons";
import { useLanguage } from "@/lib/i18n/language-context";
import { PRIMARY_NAV_ITEMS } from "@/lib/navigation";
import { cn } from "@/lib/utils";

interface SidebarNavProps {
  onNavigate?: () => void;
}

export function SidebarNav({ onNavigate }: SidebarNavProps) {
  const pathname = usePathname();
  const { t } = useLanguage();

  return (
    <nav aria-label="Primary navigation" className="flex flex-1 flex-col gap-1.5">
      {PRIMARY_NAV_ITEMS.map((item) => {
        const Icon = NAV_SECTION_ICONS[item.id];
        const isActive =
          item.href === "/dashboard"
            ? pathname === "/dashboard"
            : pathname === item.href || pathname.startsWith(`${item.href}/`);

        return (
          <Link
            key={item.id}
            href={item.href}
            onClick={onNavigate}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "flex min-h-11 items-center gap-3 rounded-xl px-3.5 py-2.5 text-base font-medium transition-colors",
              isActive
                ? "bg-[#008080] text-[#fffff0] shadow-xs"
                : "text-[#1c2526] hover:bg-[#fffdd0]"
            )}
          >
            <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{t.nav[item.labelKey]}</span>
          </Link>
        );
      })}
    </nav>
  );
}
