"use client";

import Link from "next/link";
import { Compass, Home } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useLanguage } from "@/lib/i18n/language-context";

export default function NotFoundPage() {
  const { t } = useLanguage();

  return (
    <div className="flex min-h-[70vh] items-center justify-center px-4">
      <Card className="mx-auto w-full max-w-2xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2.5">
            <Compass className="h-6 w-6 text-[#008080]" aria-hidden="true" />
            <span>{t.common.notFoundTitle}</span>
          </CardTitle>
          <CardDescription>{t.common.notFoundBody}</CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild>
            <Link href="/">
              <Home className="h-4 w-4" aria-hidden="true" />
              <span>{t.common.backToOverview}</span>
            </Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
