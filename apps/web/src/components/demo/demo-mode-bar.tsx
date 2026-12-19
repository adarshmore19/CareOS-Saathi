"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { FlaskConical, LogOut, RotateCcw } from "lucide-react";
import {
  DEMO_DATA_RESET_EVENT,
  DEMO_SESSION_CHANGE_EVENT,
  DEMO_USERS,
  exitDemoMode,
  getActiveDemoUser,
  resetDemoDatabase,
  switchDemoAccount,
  type DemoRole,
  type DemoUser,
} from "@/demo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/lib/i18n/language-context";

export function DemoModeBar() {
  const router = useRouter();
  const { t, setLanguage } = useLanguage();
  const [activeUser, setActiveUser] = useState<DemoUser | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    const sync = () => setActiveUser(getActiveDemoUser());
    sync();
    window.addEventListener(DEMO_SESSION_CHANGE_EVENT, sync);
    window.addEventListener(DEMO_DATA_RESET_EVENT, sync);
    return () => {
      window.removeEventListener(DEMO_SESSION_CHANGE_EVENT, sync);
      window.removeEventListener(DEMO_DATA_RESET_EVENT, sync);
    };
  }, []);

  if (!activeUser) return null;

  function handleSwitchRole(nextRole: DemoRole) {
    const nextUser = DEMO_USERS.find((u) => u.role === nextRole) ?? DEMO_USERS[0]!;
    switchDemoAccount(nextUser.role);
    setLanguage(nextUser.preferredLanguage);
    setToast(null);
    router.push(nextUser.dashboardPath);
    router.refresh();
  }

  function handleResetDemo() {
    resetDemoDatabase();
    setToast(t.demo.resetSuccessToast);
    router.refresh();
  }

  function handleExitDemo() {
    exitDemoMode();
    router.push("/login");
    router.refresh();
  }

  return (
    <div
      role="region"
      aria-label="Demo Mode Control Panel"
      className="border-b-2 border-[#cfb53b] bg-[#fffdd0] px-4 py-2.5 text-[#1c2526] sm:px-6 lg:px-8"
    >
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <Badge variant="warning" className="gap-1.5 border-[#cfb53b] bg-[#fdf1c7] text-[#5e4600]">
            <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.demo.currentRoleLabel}:</span>
            <strong>
              {t.demo.roleNames[activeUser.role]} · {activeUser.displayName}
            </strong>
          </Badge>
          <p className="text-xs font-medium text-[#495858] sm:text-sm">{t.demo.bannerText}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="demo-control-switch-account" className="sr-only">
            {t.demo.switchAccountLabel}
          </label>
          <select
            id="demo-control-switch-account"
            aria-label={t.demo.switchAccountLabel}
            value={activeUser.role}
            onChange={(e) => handleSwitchRole(e.target.value as DemoRole)}
            className="min-h-9 rounded-lg border border-[#cfb53b] bg-[#fffff9] px-2.5 py-1 text-xs font-medium text-[#1c2526] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#008080]"
          >
            {DEMO_USERS.map((user) => (
              <option key={user.id} value={user.role}>
                {t.demo.roleNames[user.role]} ({user.displayName})
              </option>
            ))}
          </select>

          <Button type="button" size="sm" variant="outline" onClick={handleResetDemo}>
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.demo.resetDataButton}</span>
          </Button>

          <Button type="button" size="sm" variant="destructive" onClick={handleExitDemo}>
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.demo.exitDemoButton}</span>
          </Button>
        </div>
      </div>

      {toast && (
        <p role="status" className="mx-auto mt-1.5 max-w-6xl text-xs font-semibold text-[#006666]">
          {toast}
        </p>
      )}
    </div>
  );
}
