import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { NAV_SECTION_ICONS } from "@/components/layout/nav-icons";
import { SystemStatusCard } from "@/components/dashboard/system-status-card";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PRIMARY_NAV_ITEMS } from "@/lib/navigation";

export function OverviewPanel() {
  const upcomingSections = PRIMARY_NAV_ITEMS.filter((item) => item.id !== "overview");

  return (
    <div className="space-y-8">
      <section aria-labelledby="overview-heading" className="space-y-2">
        <h1 id="overview-heading" className="text-3xl font-bold tracking-tight text-foreground">
          CareOS Saathi Workspace
        </h1>
        <p className="max-w-3xl text-lg text-muted-foreground">
          Phase 0 application foundation for elderly healthcare coordination, document readiness,
          and government benefits assistance across Marathi, Hindi, and English.
        </p>
      </section>

      <SystemStatusCard />

      <section aria-labelledby="modules-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="modules-heading" className="text-2xl font-semibold text-foreground">
            Platform Modules (Phase 0 Placeholders)
          </h2>
          <p className="text-sm text-muted-foreground">
            Navigation shell verified; domain workflows will be enabled in subsequent phases.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {upcomingSections.map((section) => {
            const Icon = NAV_SECTION_ICONS[section.id];
            return (
              <Card key={section.id} className="flex flex-col justify-between">
                <CardHeader>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-secondary text-secondary-foreground">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <Badge variant="outline">{section.plannedPhase}</Badge>
                  </div>
                  <CardTitle>{section.label}</CardTitle>
                  <CardDescription>{section.description}</CardDescription>
                </CardHeader>
                <CardContent>
                  <Link
                    href={section.href}
                    className="inline-flex min-h-11 items-center gap-2 text-base font-medium text-primary hover:underline"
                  >
                    <span>Open {section.label}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>
    </div>
  );
}
