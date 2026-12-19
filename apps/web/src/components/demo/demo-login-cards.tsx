"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  FlaskConical,
  HeartHandshake,
  ShieldCheck,
  UserCheck,
  Users,
} from "lucide-react";
import { DEMO_USERS, enterDemoMode, findDemoUser, loadDemoDatabase, type DemoRole } from "@/demo";
import { NouveauButton, NouveauCard } from "@/components/nouveau";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/lib/i18n/language-context";

const ROLE_ICON_MAP: Record<DemoRole, typeof UserCheck> = {
  ELDER: UserCheck,
  FAMILY: Users,
  CARETAKER: HeartHandshake,
  ADMIN: ShieldCheck,
};

export function DemoLoginCards() {
  const router = useRouter();
  const { setLanguage, t } = useLanguage();
  const [selectedRole, setSelectedRole] = useState<DemoRole>("ELDER");

  function handleExploreDemo(roleOrId: DemoRole | string) {
    const targetUser = findDemoUser(roleOrId);
    loadDemoDatabase();
    enterDemoMode(targetUser.role);
    setLanguage(targetUser.preferredLanguage);
    router.push(targetUser.dashboardPath);
    router.refresh();
  }

  return (
    <section id="demo" aria-labelledby="demo-login-cards-heading" className="space-y-6">
      <NouveauCard ornate className="space-y-5 border-2 border-[#cfb53b]/70 bg-[#fffdd0]/45 p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <Badge variant="warning" className="gap-1.5">
              <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Frontend-Only Interactive Demo</span>
            </Badge>
            <h2 id="demo-login-cards-heading" className="text-2xl font-bold text-[#1c2526]">
              {t.demo.cardsTitle}
            </h2>
            <p className="max-w-2xl text-sm text-[#495858]">{t.demo.cardsSubtitle}</p>
          </div>

          <div className="flex flex-wrap items-end gap-2">
            <div className="space-y-1">
              <Label htmlFor="demo-quick-selector" className="text-xs text-[#495858]">
                {t.demo.quickSelectorLabel}
              </Label>
              <select
                id="demo-quick-selector"
                value={selectedRole}
                onChange={(e) => setSelectedRole(e.target.value as DemoRole)}
                className="min-h-11 rounded-xl border border-[#d6ceb0] bg-[#fffff9] px-3 py-2 text-sm font-medium text-[#1c2526] focus-visible:border-[#008080] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#008080]"
              >
                {DEMO_USERS.map((user) => (
                  <option key={user.id} value={user.role}>
                    {t.demo.roleNames[user.role]} — {user.displayName}
                  </option>
                ))}
              </select>
            </div>
            <NouveauButton
              type="button"
              variant="secondary"
              onClick={() => handleExploreDemo(selectedRole)}
            >
              <span>{t.demo.exploreDemoButton}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </NouveauButton>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {DEMO_USERS.map((user) => {
            const Icon = ROLE_ICON_MAP[user.role];
            return (
              <NouveauCard
                key={user.id}
                className="flex flex-col justify-between gap-4 border-[#cfb53b]/60 bg-[#fffff0] p-5 transition-shadow hover:shadow-md"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#cfb53b] bg-[#008080]/10 text-[#008080]">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <Badge variant="outline">{t.demo.roleNames[user.role]}</Badge>
                  </div>

                  <div>
                    <h3 className="text-lg font-bold text-[#1c2526]">{user.displayName}</h3>
                    <p className="font-mono text-xs text-[#495858]">{user.locationLabel}</p>
                  </div>

                  <p className="text-sm leading-relaxed text-[#495858]">{user.shortDescription}</p>
                </div>

                <div className="space-y-2 border-t border-[#d6ceb0]/70 pt-3">
                  <p className="truncate font-mono text-[11px] text-[#495858]">{user.email}</p>
                  <NouveauButton
                    type="button"
                    className="w-full"
                    data-testid={`explore-demo-${user.role.toLowerCase()}`}
                    onClick={() => handleExploreDemo(user.role)}
                  >
                    <span>{t.demo.exploreDemoButton}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </NouveauButton>
                </div>
              </NouveauCard>
            );
          })}
        </div>
      </NouveauCard>
    </section>
  );
}
