"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { ElderProfile, ProfileSummary } from "@careos-saathi/shared-types";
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
  const [tick, setTick] = useState(0);

  const reload = useCallback(() => {
    setTick((n) => n + 1);
  }, []);

  useEffect(() => {
    let active = true;
    async function load() {
      setError(null);
      try {
        const supabase = createSupabaseBrowserClient();
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (!session) {
          routerRef.current.replace("/login");
          return;
        }
        if (!active) return;

        setAccessToken(session.access_token);
        const [profileRes, eldersRes] = await Promise.all([
          identityService.getMyProfile(session.access_token),
          identityService.listElders(session.access_token),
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

  return { loading, error, accessToken, profile, elders, reload };
}
