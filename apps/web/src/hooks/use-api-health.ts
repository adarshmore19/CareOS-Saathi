"use client";

import { useCallback, useEffect, useState } from "react";
import type { ApiMetadataData, HealthData } from "@careos-saathi/shared-types";
import { ApiClientError } from "@/lib/api-client";
import { healthService } from "@/services/health.service";

export interface ApiHealthState {
  status: "loading" | "connected" | "offline";
  health: HealthData | null;
  metadata: ApiMetadataData | null;
  errorMessage: string | null;
  refresh: () => void;
}

export function useApiHealth(): ApiHealthState {
  const [status, setStatus] = useState<"loading" | "connected" | "offline">("loading");
  const [health, setHealth] = useState<HealthData | null>(null);
  const [metadata, setMetadata] = useState<ApiMetadataData | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  const refresh = useCallback(() => {
    setTick((current) => current + 1);
  }, []);

  useEffect(() => {
    let active = true;
    setStatus("loading");
    setErrorMessage(null);

    Promise.all([healthService.getLiveness(), healthService.getApiMetadata()])
      .then(([healthRes, metaRes]) => {
        if (!active) return;
        setHealth(healthRes.data);
        setMetadata(metaRes.data);
        setStatus("connected");
      })
      .catch((error: unknown) => {
        if (!active) return;
        const message =
          error instanceof ApiClientError
            ? error.message
            : "Backend service is currently unreachable.";
        setHealth(null);
        setMetadata(null);
        setErrorMessage(message);
        setStatus("offline");
      });

    return () => {
      active = false;
    };
  }, [tick]);

  return { status, health, metadata, errorMessage, refresh };
}
