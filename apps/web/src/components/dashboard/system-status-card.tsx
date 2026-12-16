"use client";

import { Activity, AlertCircle, CheckCircle2, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useApiHealth } from "@/hooks/use-api-health";

export function SystemStatusCard() {
  const { status, health, metadata, errorMessage, refresh } = useApiHealth();

  return (
    <Card aria-live="polite">
      <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2.5">
            <Activity className="h-5 w-5 text-primary" aria-hidden="true" />
            <span>Backend Service Connectivity</span>
          </CardTitle>
          <CardDescription>
            Live status from the FastAPI service (`/health` and `/api/v1`).
          </CardDescription>
        </div>

        <div className="flex items-center gap-3">
          {status === "loading" && <Badge variant="outline">Checking connection...</Badge>}
          {status === "connected" && (
            <Badge variant="success">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>API Connected</span>
            </Badge>
          )}
          {status === "offline" && (
            <Badge variant="warning">
              <AlertCircle className="h-4 w-4" aria-hidden="true" />
              <span>API Unreachable</span>
            </Badge>
          )}

          <Button
            variant="outline"
            size="sm"
            onClick={refresh}
            disabled={status === "loading"}
            aria-label="Refresh backend connectivity status"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Refresh</span>
          </Button>
        </div>
      </CardHeader>

      <CardContent>
        {status === "loading" && (
          <div className="grid gap-3 sm:grid-cols-3" role="status" aria-busy="true">
            <div className="h-20 animate-pulse rounded-lg bg-muted" />
            <div className="h-20 animate-pulse rounded-lg bg-muted" />
            <div className="h-20 animate-pulse rounded-lg bg-muted" />
          </div>
        )}

        {status === "connected" && health && metadata && (
          <dl className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-lg border border-border bg-background p-4">
              <dt className="text-sm font-medium text-muted-foreground">Service</dt>
              <dd className="mt-1 text-lg font-semibold text-foreground">{metadata.name}</dd>
            </div>
            <div className="rounded-lg border border-border bg-background p-4">
              <dt className="text-sm font-medium text-muted-foreground">API Version &amp; Env</dt>
              <dd className="mt-1 text-lg font-semibold text-foreground">
                v{metadata.version} ({metadata.environment})
              </dd>
            </div>
            <div className="rounded-lg border border-border bg-background p-4">
              <dt className="text-sm font-medium text-muted-foreground">Supported Languages</dt>
              <dd className="mt-1 text-lg font-semibold uppercase text-foreground">
                {metadata.supportedLanguages.join(" · ")}
              </dd>
            </div>
          </dl>
        )}

        {status === "offline" && (
          <div
            role="status"
            className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-base text-amber-950"
          >
            <p className="font-semibold">Backend API is not currently responding.</p>
            <p className="mt-1 text-sm">
              {errorMessage ?? "Start the FastAPI service and retry connectivity check."}
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
