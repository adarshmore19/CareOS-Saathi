"use client";

import { useEffect } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useLanguage } from "@/lib/i18n/language-context";

interface GlobalErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function GlobalError({ error, reset }: GlobalErrorProps) {
  const { t } = useLanguage();

  useEffect(() => {
    console.error("Application boundary caught an error", { digest: error.digest });
  }, [error]);

  return (
    <div className="flex min-h-[70vh] items-center justify-center px-4">
      <Card role="alert" className="mx-auto w-full max-w-2xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2.5 text-[#800020]">
            <AlertTriangle className="h-6 w-6" aria-hidden="true" />
            <span>{t.common.unexpectedErrorTitle}</span>
          </CardTitle>
          <CardDescription>{t.common.unexpectedErrorBody}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          <Button onClick={reset}>
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>{t.common.tryAgain}</span>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
