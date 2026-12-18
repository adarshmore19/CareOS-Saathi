"use client";

import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BellRing,
  CalendarClock,
  CheckCircle2,
  ListChecks,
  Pill,
  SkipForward,
} from "lucide-react";
import type { CareOverview, ElderProfile } from "@careos-saathi/shared-types";
import { NouveauButton, NouveauCard } from "@/components/nouveau";
import { Badge } from "@/components/ui/badge";
import { useLanguage } from "@/lib/i18n/language-context";
import { careService } from "@/services/care.service";

interface CareOverviewCardsProps {
  elder: ElderProfile;
  overview: CareOverview | null;
  accessToken: string;
  currentUserId?: string;
  mode: "ELDER" | "FAMILY" | "CARETAKER";
  onChanged: () => void;
}

export function CareOverviewCards({
  elder,
  overview,
  accessToken,
  currentUserId,
  mode,
  onChanged,
}: CareOverviewCardsProps) {
  const { t } = useLanguage();
  const canManageCare = elder.permissions?.includes("MANAGE_CARE") ?? false;

  const visibleTasks =
    mode === "CARETAKER" && !canManageCare && currentUserId
      ? (overview?.pendingTasks ?? []).filter((task) => task.assignedToUserId === currentUserId)
      : (overview?.pendingTasks ?? []);

  return (
    <section aria-labelledby="care-overview-section-heading" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="care-overview-section-heading" className="text-2xl font-bold text-[#1c2526]">
          {t.care.overviewHeading} — {elder.fullName}
        </h2>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/medications"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#008080] bg-[#008080] px-4 py-2 text-sm font-medium text-[#fffff0] hover:bg-[#006666]"
          >
            <Pill className="h-4 w-4" aria-hidden="true" />
            <span>{t.care.openMedicationsLink}</span>
          </Link>
          <Link
            href="/my-care"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#d6ceb0] bg-[#fffff0] px-4 py-2 text-sm font-medium text-[#1c2526] hover:bg-[#fffdd0]"
          >
            <span>{t.care.openMyCareLink}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>

      {/* Summary metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <NouveauCard className="p-4">
          <p className="text-sm text-[#495858]">{t.care.activeMedsCount}</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#008080]">
            {overview?.activeMedicationsCount ?? 0}
          </p>
        </NouveauCard>
        <NouveauCard className="p-4">
          <p className="text-sm text-[#495858]">{t.care.missedAlertsHeading}</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#800020]">
            {overview?.missedRecordings.length ?? 0}
          </p>
        </NouveauCard>
        <NouveauCard className="p-4">
          <p className="text-sm text-[#495858]">{t.care.upcomingAppointmentsHeading}</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#005f9e]">
            {overview?.upcomingAppointments.length ?? 0}
          </p>
        </NouveauCard>
        <NouveauCard className="p-4">
          <p className="text-sm text-[#495858]">
            {mode === "CARETAKER" ? t.care.assignedTasksHeading : t.care.pendingTasksHeading}
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#1c2526]">{visibleTasks.length}</p>
        </NouveauCard>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Today's Medications */}
        <NouveauCard className="space-y-3 p-6">
          <div className="flex items-center gap-2">
            <Pill className="h-5 w-5 text-[#008080]" aria-hidden="true" />
            <h3 className="text-lg font-bold text-[#1c2526]">{t.care.todayChecklistHeading}</h3>
          </div>
          {(overview?.todayOccurrences ?? []).length === 0 ? (
            <p className="text-sm text-[#495858]">{t.care.todayChecklistEmpty}</p>
          ) : (
            <ul className="space-y-2.5">
              {overview?.todayOccurrences.map((occ) => (
                <li
                  key={`${occ.scheduleId}:${occ.scheduledFor}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#d6ceb0] bg-[#fffff0] p-3.5 text-sm"
                >
                  <div>
                    <p className="font-bold text-[#1c2526]">
                      {occ.medicationName} ({occ.dosage}
                      {occ.dosageUnit ? ` ${occ.dosageUnit}` : ""})
                    </p>
                    <p className="font-mono text-xs text-[#495858]">
                      {new Date(occ.scheduledFor).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                  </div>
                  {occ.log ? (
                    <Badge
                      variant={
                        occ.log.status === "TAKEN"
                          ? "success"
                          : occ.log.status === "MISSED"
                            ? "destructive"
                            : "info"
                      }
                    >
                      {t.care.logStatuses[occ.log.status]}
                    </Badge>
                  ) : canManageCare ? (
                    <div className="flex gap-2">
                      <NouveauButton
                        size="sm"
                        onClick={() =>
                          void careService
                            .recordMedicationLog(
                              elder.id,
                              {
                                medicationId: occ.medicationId,
                                scheduleId: occ.scheduleId,
                                scheduledFor: occ.scheduledFor,
                                status: "TAKEN",
                              },
                              accessToken
                            )
                            .then(onChanged)
                        }
                      >
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        <span>{t.care.markTaken}</span>
                      </NouveauButton>
                      <NouveauButton
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          void careService
                            .recordMedicationLog(
                              elder.id,
                              {
                                medicationId: occ.medicationId,
                                scheduleId: occ.scheduleId,
                                scheduledFor: occ.scheduledFor,
                                status: "SKIPPED",
                              },
                              accessToken
                            )
                            .then(onChanged)
                        }
                      >
                        <SkipForward className="h-4 w-4" aria-hidden="true" />
                        <span>{t.care.markSkipped}</span>
                      </NouveauButton>
                    </div>
                  ) : (
                    <Badge variant="warning">{t.care.followupStatuses.PENDING}</Badge>
                  )}
                </li>
              ))}
            </ul>
          )}
        </NouveauCard>

        {/* Missed Recording Alerts & Reminders */}
        <NouveauCard className="space-y-3 p-6">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-[#800020]" aria-hidden="true" />
            <h3 className="text-lg font-bold text-[#1c2526]">{t.care.missedAlertsHeading}</h3>
          </div>
          {(overview?.missedRecordings ?? []).length === 0 ? (
            <p className="text-sm text-[#495858]">{t.care.missedAlertsEmpty}</p>
          ) : (
            <ul className="space-y-2.5">
              {overview?.missedRecordings.map((missed) => (
                <li
                  key={missed.id}
                  className="rounded-xl border border-[#800020]/30 bg-[#fae8ec]/60 p-3.5 text-sm"
                >
                  <p className="font-bold text-[#800020]">{t.care.missedRecordingMessage}</p>
                  <p className="font-mono text-xs text-[#495858]">
                    {new Date(missed.scheduledFor).toLocaleString()}
                  </p>
                </li>
              ))}
            </ul>
          )}

          <div className="border-t border-[#d6ceb0] pt-3">
            <div className="mb-2 flex items-center gap-2">
              <BellRing className="h-4 w-4 text-[#008080]" aria-hidden="true" />
              <h4 className="text-base font-bold text-[#1c2526]">
                {t.care.upcomingRemindersHeading}
              </h4>
            </div>
            {(overview?.upcomingReminders ?? []).length === 0 ? (
              <p className="text-sm text-[#495858]">{t.care.upcomingRemindersEmpty}</p>
            ) : (
              <ul className="space-y-1.5 text-sm">
                {overview?.upcomingReminders.slice(0, 4).map((rem) => (
                  <li key={rem.id} className="flex items-center justify-between gap-2">
                    <span>{rem.reminderType}</span>
                    <span className="font-mono text-xs text-[#495858]">
                      {new Date(rem.scheduledFor).toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </NouveauCard>

        {/* Upcoming Appointments */}
        <NouveauCard className="space-y-3 p-6">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-5 w-5 text-[#005f9e]" aria-hidden="true" />
            <h3 className="text-lg font-bold text-[#1c2526]">
              {t.care.upcomingAppointmentsHeading}
            </h3>
          </div>
          {(overview?.upcomingAppointments ?? []).length === 0 ? (
            <p className="text-sm text-[#495858]">{t.care.upcomingAppointmentsEmpty}</p>
          ) : (
            <ul className="space-y-2.5">
              {overview?.upcomingAppointments.map((appt) => (
                <li
                  key={appt.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#d6ceb0] bg-[#fffff0] p-3.5 text-sm"
                >
                  <div>
                    <p className="font-bold text-[#1c2526]">{appt.title}</p>
                    <p className="font-mono text-xs text-[#495858]">
                      {new Date(appt.scheduledAt).toLocaleString()}
                    </p>
                  </div>
                  <Badge variant="info">{t.care.appointmentStatuses[appt.status]}</Badge>
                </li>
              ))}
            </ul>
          )}
        </NouveauCard>

        {/* Pending / Assigned Care Tasks */}
        <NouveauCard className="space-y-3 p-6">
          <div className="flex items-center gap-2">
            <ListChecks className="h-5 w-5 text-[#008080]" aria-hidden="true" />
            <h3 className="text-lg font-bold text-[#1c2526]">
              {mode === "CARETAKER" ? t.care.assignedTasksHeading : t.care.pendingTasksHeading}
            </h3>
          </div>
          {visibleTasks.length === 0 ? (
            <p className="text-sm text-[#495858]">
              {mode === "CARETAKER" ? t.care.assignedTasksEmpty : t.care.pendingTasksEmpty}
            </p>
          ) : (
            <ul className="space-y-2.5">
              {visibleTasks.map((task) => {
                const canComplete =
                  canManageCare || (currentUserId && task.assignedToUserId === currentUserId);
                return (
                  <li
                    key={task.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#d6ceb0] bg-[#fffff0] p-3.5 text-sm"
                  >
                    <div>
                      <p className="font-bold text-[#1c2526]">{task.title}</p>
                      <p className="text-xs text-[#495858]">
                        {task.category} · {t.care.priorities[task.priority]}
                      </p>
                    </div>
                    {canComplete && (
                      <NouveauButton
                        size="sm"
                        onClick={() =>
                          void careService
                            .completeCareTask(elder.id, task.id, accessToken)
                            .then(onChanged)
                        }
                      >
                        {t.care.completeTask}
                      </NouveauButton>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </NouveauCard>
      </div>
    </section>
  );
}
