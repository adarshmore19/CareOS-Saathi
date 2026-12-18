"use client";

import { useState } from "react";
import { Bell, Check, CheckCheck } from "lucide-react";
import type { CareNotification } from "@careos-saathi/shared-types";
import { NouveauButton, NouveauCard } from "@/components/nouveau";
import { Badge } from "@/components/ui/badge";
import { useLanguage } from "@/lib/i18n/language-context";
import { careService } from "@/services/care.service";

interface NotificationsPanelProps {
  notifications: CareNotification[];
  unreadCount: number;
  accessToken: string;
  onUpdated: () => void;
}

export function NotificationsPanel({
  notifications,
  unreadCount,
  accessToken,
  onUpdated,
}: NotificationsPanelProps) {
  const { t } = useLanguage();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  async function handleReadOne(id: string) {
    setBusyId(id);
    try {
      await careService.markNotificationRead(id, accessToken);
      onUpdated();
    } finally {
      setBusyId(null);
    }
  }

  async function handleReadAll() {
    setMarkingAll(true);
    try {
      await careService.markAllNotificationsRead(accessToken);
      onUpdated();
    } finally {
      setMarkingAll(false);
    }
  }

  return (
    <NouveauCard className="space-y-4 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Bell className="h-5 w-5 text-[#008080]" aria-hidden="true" />
          <h2 className="text-xl font-bold text-[#1c2526]">{t.care.notificationsHeading}</h2>
          <Badge variant={unreadCount > 0 ? "warning" : "outline"}>
            {unreadCount} {t.care.unreadLabel}
          </Badge>
        </div>
        {unreadCount > 0 && (
          <NouveauButton
            size="sm"
            variant="outline"
            disabled={markingAll}
            onClick={() => void handleReadAll()}
          >
            <CheckCheck className="h-4 w-4" aria-hidden="true" />
            <span>{t.care.markAllRead}</span>
          </NouveauButton>
        )}
      </div>

      {notifications.length === 0 ? (
        <p className="text-base text-[#495858]">{t.care.notificationsEmpty}</p>
      ) : (
        <ul className="space-y-2.5">
          {notifications.map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#d6ceb0] bg-[#fffff0] p-4"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-bold text-[#1c2526]">{item.title}</p>
                  {item.readAt === null && <Badge variant="warning">{t.care.unreadLabel}</Badge>}
                </div>
                <p className="text-sm text-[#495858]">{item.body}</p>
                <p className="font-mono text-xs text-[#495858]">
                  {new Date(item.createdAt).toLocaleString()}
                </p>
              </div>
              {item.readAt === null && (
                <NouveauButton
                  size="sm"
                  variant="secondary"
                  disabled={busyId === item.id}
                  onClick={() => void handleReadOne(item.id)}
                >
                  <Check className="h-4 w-4" aria-hidden="true" />
                  <span>{t.care.markRead}</span>
                </NouveauButton>
              )}
            </li>
          ))}
        </ul>
      )}
    </NouveauCard>
  );
}
