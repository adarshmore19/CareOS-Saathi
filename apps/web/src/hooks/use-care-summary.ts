"use client";

import { useCallback, useEffect, useState } from "react";
import type { CareNotification, CareOverview } from "@careos-saathi/shared-types";
import { careService } from "@/services/care.service";

export function useCareSummary(elderId: string | null | undefined, accessToken: string | null) {
  const [overview, setOverview] = useState<CareOverview | null>(null);
  const [notifications, setNotifications] = useState<CareNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [tick, setTick] = useState(0);

  const refreshCare = useCallback(() => {
    setTick((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!elderId || !accessToken) {
      setOverview(null);
      return;
    }
    let active = true;
    careService
      .getOverview(elderId, accessToken)
      .then((res) => {
        if (active) setOverview(res.data);
      })
      .catch(() => {
        if (active) setOverview(null);
      });
    return () => {
      active = false;
    };
  }, [elderId, accessToken, tick]);

  useEffect(() => {
    if (!accessToken) return;
    let active = true;
    Promise.all([
      careService.listNotifications(accessToken),
      careService.getUnreadCount(accessToken),
    ])
      .then(([listRes, countRes]) => {
        if (active) {
          setNotifications(listRes.data.items);
          setUnreadCount(countRes.data.unreadCount);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [accessToken, tick]);

  return { overview, notifications, unreadCount, refreshCare };
}
