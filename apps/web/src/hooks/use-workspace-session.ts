"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { ElderProfile, ProfileSummary } from "@careos-saathi/shared-types";
import {
  DEMO_ACCESS_TOKEN,
  DEMO_DATA_RESET_EVENT,
  DEMO_SESSION_CHANGE_EVENT,
  isDemoModeActive,
} from "@/demo";
import { ApiClientError } from "@/lib/api-client";
import { useLanguage } from "@/lib/i18n/language-context";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { identityService } from "@/services/identity.service";

export interface WorkspaceSessionState {
  loading: boolean;
  error: string | null;
  accessToken: string | null;
  profile: ProfileSummary | null;
  elders: ElderProfile[];
  isDemo: boolean;
  reload: () => void;
}

export function useWorkspaceSession(): WorkspaceSessionState {
  const router = useRouter();
  const routerRef = useRef(router);
  routerRef.current = router;
  const { setLanguage } = useLanguage();
  const setLanguageRef = useRef(setLanguage);
  setLanguageRef.current = setLanguage;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [profile, setProfile] = useState<ProfileSummary | null>(null);
  const [elders, setElders] = useState<ElderProfile[]>([]);
  const [isDemo, setIsDemo] = useState(false);
  const [tick, setTick] = useState(0);

  const reload = useCallback(() => {
    setTick((n) => n + 1);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleSync = () => setTick((n) => n + 1);
    window.addEventListener(DEMO_SESSION_CHANGE_EVENT, handleSync);
    window.addEventListener(DEMO_DATA_RESET_EVENT, handleSync);
    return () => {
      window.removeEventListener(DEMO_SESSION_CHANGE_EVENT, handleSync);
      window.removeEventListener(DEMO_DATA_RESET_EVENT, handleSync);
    };
  }, []);

  useEffect(() => {
    let active = true;
    async function load() {
      setError(null);
      try {
        let token: string | null = null;
        if (isDemoModeActive()) {
          setIsDemo(true);
          token = DEMO_ACCESS_TOKEN;
        } else {
          setIsDemo(false);
          const supabase = createSupabaseBrowserClient();
          const {
            data: { session },
          } = await supabase.auth.getSession();
          token = session?.access_token ?? null;
        }

        if (!token) {
          routerRef.current.replace("/login");
          return;
        }
        if (!active) return;

        setAccessToken(token);
        const [profileRes, eldersRes] = await Promise.all([
          identityService.getMyProfile(token),
          identityService.listElders(token),
        ]);
        if (!active) return;

        if (!profileRes.data.onboardingCompleted) {
          routerRef.current.replace("/onboarding");
          return;
        }

        setProfile(profileRes.data);
        setElders(eldersRes.data);
        setLanguageRef.current(profileRes.data.preferredLanguage);
      } catch (err) {
        if (!active) return;
        if (err instanceof ApiClientError && err.status === 404) {
          routerRef.current.replace("/onboarding");
          return;
        }
        setError(
          err instanceof ApiClientError
            ? err.message
            : "Unable to load your CareOS Saathi workspace."
        );
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [tick]);

  return { loading, error, accessToken, profile, elders, isDemo, reload };
}
