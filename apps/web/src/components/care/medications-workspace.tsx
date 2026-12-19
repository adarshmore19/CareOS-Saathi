"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Edit3,
  PauseCircle,
  Pill,
  PlayCircle,
  Plus,
  SkipForward,
  XCircle,
} from "lucide-react";
import type {
  CareOverview,
  Medication,
  MedicationLog,
  MedicationSchedule,
  ScheduleType,
} from "@careos-saathi/shared-types";
import { ElderSwitcher } from "@/components/care/elder-switcher";
import { FloralFrame, NouveauButton, NouveauCard } from "@/components/nouveau";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useWorkspaceSession } from "@/hooks/use-workspace-session";
import { ApiClientError } from "@/lib/api-client";
import { useLanguage } from "@/lib/i18n/language-context";
import { careService } from "@/services/care.service";

function medStatusBadge(status: Medication["status"]) {
  switch (status) {
    case "ACTIVE":
      return { variant: "success" as const, Icon: CheckCircle2 };
    case "PAUSED":
      return { variant: "warning" as const, Icon: PauseCircle };
    case "COMPLETED":
      return { variant: "info" as const, Icon: CheckCircle2 };
    case "DISCONTINUED":
      return { variant: "destructive" as const, Icon: XCircle };
  }
}

function logStatusBadge(status: MedicationLog["status"]) {
  switch (status) {
    case "TAKEN":
      return { variant: "success" as const, Icon: CheckCircle2 };
    case "SKIPPED":
      return { variant: "info" as const, Icon: SkipForward };
    case "MISSED":
      return { variant: "destructive" as const, Icon: AlertTriangle };
  }
}

export function MedicationsWorkspace() {
  const { loading, error, accessToken, elders } = useWorkspaceSession();
  const { t } = useLanguage();

  const [selectedElderId, setSelectedElderId] = useState<string | null>(null);
  const activeElder = elders.find((e) => e.id === selectedElderId) ?? elders[0] ?? null;
  const canManageCare = activeElder?.permissions?.includes("MANAGE_CARE") ?? false;

  const [overview, setOverview] = useState<CareOverview | null>(null);
  const [medications, setMedications] = useState<Medication[]>([]);
  const [schedules, setSchedules] = useState<MedicationSchedule[]>([]);
  const [logs, setLogs] = useState<MedicationLog[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Add / Edit medication form
  const [editingMedId, setEditingMedId] = useState<string | null>(null);
  const [medName, setMedName] = useState("");
  const [medDosage, setMedDosage] = useState("");
  const [medUnit, setMedUnit] = useState("");
  const [medPrescriber, setMedPrescriber] = useState("");
  const [medInstructions, setMedInstructions] = useState("");
  const [medStartDate, setMedStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [medEndDate, setMedEndDate] = useState("");
  const [savingMed, setSavingMed] = useState(false);

  // Expanded details & confirmation prompt for status changes
  const [expandedMedId, setExpandedMedId] = useState<string | null>(null);
  const [confirmStatusAction, setConfirmStatusAction] = useState<{
    medId: string;
    medName: string;
    action: "PAUSE" | "RESUME" | "DISCONTINUE" | "DELETE";
  } | null>(null);

  // Schedule form
  const [schedMedId, setSchedMedId] = useState("");
  const [schedType, setSchedType] = useState<ScheduleType>("DAILY");
  const [schedTime, setSchedTime] = useState("08:00");
  const [schedExtraTimes, setSchedExtraTimes] = useState("08:00, 20:00");
  const [schedWeekdays, setSchedWeekdays] = useState<number[]>([0, 2, 4]);
  const [schedIntervalDays, setSchedIntervalDays] = useState("2");
  const [schedTimezone, setSchedTimezone] = useState("Asia/Kolkata");
  const [savingSched, setSavingSched] = useState(false);

  // Optional checklist dose notes
  const [doseNotes, setDoseNotes] = useState<Record<string, string>>({});

  const loadCareData = useCallback(async () => {
    if (!accessToken || !activeElder) return;
    setLoadingData(true);
    setActionError(null);
    try {
      const [ovRes, medsRes, schedRes, logsRes] = await Promise.all([
        careService.getOverview(activeElder.id, accessToken),
        careService.listMedications(activeElder.id, accessToken),
        careService.listSchedules(activeElder.id, accessToken),
        careService.listMedicationLogs(activeElder.id, accessToken),
      ]);
      setOverview(ovRes.data);
      setMedications(medsRes.data.items);
      setSchedules(schedRes.data.items);
      setLogs(logsRes.data.items);
      if (medsRes.data.items[0]) {
        const firstMedId = medsRes.data.items[0].id;
        setSchedMedId((prev) => prev || firstMedId);
      }
    } catch (err) {
      setActionError(err instanceof ApiClientError ? err.message : t.common.unexpectedErrorBody);
    } finally {
      setLoadingData(false);
    }
  }, [accessToken, activeElder, t.common.unexpectedErrorBody]);

  useEffect(() => {
    void loadCareData();
  }, [loadCareData]);

  function resetMedForm() {
    setEditingMedId(null);
    setMedName("");
    setMedDosage("");
    setMedUnit("");
    setMedPrescriber("");
    setMedInstructions("");
    setMedStartDate(new Date().toISOString().slice(0, 10));
    setMedEndDate("");
  }

  function startEditMed(med: Medication) {
    setEditingMedId(med.id);
    setMedName(med.name);
    setMedDosage(med.dosage);
    setMedUnit(med.dosageUnit ?? "");
    setMedPrescriber(med.prescribedBy ?? "");
    setMedInstructions(med.instructions ?? "");
    setMedStartDate(med.startDate);
    setMedEndDate(med.endDate ?? "");
  }

  async function handleSaveMedication(e: React.FormEvent) {
    e.preventDefault();
    if (!accessToken || !activeElder) return;
    if (!medName.trim() || !medDosage.trim()) {
      setActionError(t.care.validationRequired);
      return;
    }
    setSavingMed(true);
    setActionError(null);
    setFeedback(null);
    try {
      const payload = {
        name: medName.trim(),
        dosage: medDosage.trim(),
        dosageUnit: medUnit.trim() || null,
        prescribedBy: medPrescriber.trim() || null,
        instructions: medInstructions.trim() || null,
        startDate: medStartDate,
        endDate: medEndDate || null,
      };
      if (editingMedId) {
        await careService.updateMedication(activeElder.id, editingMedId, payload, accessToken);
      } else {
        await careService.createMedication(activeElder.id, payload, accessToken);
      }
      resetMedForm();
      setFeedback(t.common.saveChanges);
      await loadCareData();
    } catch (err) {
      setActionError(err instanceof ApiClientError ? err.message : t.common.unexpectedErrorBody);
    } finally {
      setSavingMed(false);
    }
  }

  async function handleConfirmStatusChange() {
    if (!accessToken || !activeElder || !confirmStatusAction) return;
    setActionError(null);
    try {
      if (confirmStatusAction.action === "PAUSE") {
        await careService.pauseMedication(activeElder.id, confirmStatusAction.medId, accessToken);
      } else if (confirmStatusAction.action === "RESUME") {
        await careService.resumeMedication(activeElder.id, confirmStatusAction.medId, accessToken);
      } else if (confirmStatusAction.action === "DELETE") {
        await careService.deleteMedication(activeElder.id, confirmStatusAction.medId, accessToken);
      } else {
        await careService.updateMedication(
          activeElder.id,
          confirmStatusAction.medId,
          { status: "DISCONTINUED" },
          accessToken
        );
      }
      setConfirmStatusAction(null);
      await loadCareData();
    } catch (err) {
      setActionError(err instanceof ApiClientError ? err.message : t.common.unexpectedErrorBody);
    }
  }

  async function handleCreateSchedule(e: React.FormEvent) {
    e.preventDefault();
    if (!accessToken || !activeElder || !schedMedId) return;
    setSavingSched(true);
    setActionError(null);
    try {
      const times =
        schedType === "MULTIPLE_DAILY"
          ? schedExtraTimes
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean)
          : [schedTime];
      await careService.createSchedule(
        activeElder.id,
        {
          medicationId: schedMedId,
          scheduleType: schedType,
          scheduledTime: `${schedTime}:00`,
          recurrenceConfig: {
            times,
            weekdays: schedType === "WEEKDAYS" ? schedWeekdays : [],
            intervalDays: schedType === "CUSTOM" ? Number(schedIntervalDays || 1) : null,
          },
          timezone: schedTimezone.trim() || "UTC",
          startDate: new Date().toISOString().slice(0, 10),
        },
        accessToken
      );
      await loadCareData();
    } catch (err) {
      setActionError(err instanceof ApiClientError ? err.message : t.common.unexpectedErrorBody);
    } finally {
      setSavingSched(false);
    }
  }

  async function handleRecordDose(
    medicationId: string,
    scheduleId: string,
    scheduledFor: string,
    status: "TAKEN" | "SKIPPED"
  ) {
    if (!accessToken || !activeElder) return;
    setActionError(null);
    try {
      const key = `${scheduleId}:${scheduledFor}`;
      await careService.recordMedicationLog(
        activeElder.id,
        {
          medicationId,
          scheduleId,
          scheduledFor,
          status,
          notes: doseNotes[key]?.trim() || null,
        },
        accessToken
      );
      await loadCareData();
    } catch (err) {
      setActionError(err instanceof ApiClientError ? err.message : t.common.unexpectedErrorBody);
    }
  }

  function toggleWeekday(day: number) {
    setSchedWeekdays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort()
    );
  }

  if (loading) {
    return (
      <div
        className="space-y-4"
        role="status"
        aria-busy="true"
        aria-label={t.common.loadingWorkspace}
      >
        <div className="h-32 animate-pulse rounded-xl bg-[#f5f2dc]" />
        <div className="h-64 animate-pulse rounded-xl bg-[#f5f2dc]" />
      </div>
    );
  }

  if (error) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-[#800020]/35 bg-[#fae8ec] p-5 text-[#800020]"
      >
        {error}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <FloralFrame>
        <div className="space-y-2">
          <Badge variant="default">
            <Pill className="h-4 w-4" aria-hidden="true" />
            <span>{t.nav.medications}</span>
          </Badge>
          <h1 className="text-3xl font-bold text-[#1c2526]">{t.care.medicationsTitle}</h1>
          <p className="max-w-3xl text-base text-[#495858]">{t.care.medicationsSubtitle}</p>
        </div>
      </FloralFrame>

      <ElderSwitcher
        elders={elders}
        selectedElderId={activeElder?.id ?? null}
        onSelect={setSelectedElderId}
      />

      {actionError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-[#800020]/35 bg-[#fae8ec] p-4 text-sm text-[#800020]"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <p>{actionError}</p>
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-[#808000]/40 bg-[#f4f6dc] p-4 text-sm text-[#3d4300]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <p>{feedback}</p>
        </div>
      )}

      {confirmStatusAction && (
        <div
          role="alertdialog"
          aria-labelledby="confirm-med-status-heading"
          className="space-y-3 rounded-xl border-2 border-[#800020] bg-[#fae8ec] p-5"
        >
          <p id="confirm-med-status-heading" className="text-base font-bold text-[#800020]">
            {t.care.confirmStatusChange} ({confirmStatusAction.medName} —{" "}
            {confirmStatusAction.action})
          </p>
          <div className="flex flex-wrap gap-3">
            <NouveauButton
              size="sm"
              variant="destructive"
              onClick={() => void handleConfirmStatusChange()}
            >
              {t.care.confirmActionYes}
            </NouveauButton>
            <NouveauButton size="sm" variant="outline" onClick={() => setConfirmStatusAction(null)}>
              {t.care.confirmActionCancel}
            </NouveauButton>
          </div>
        </div>
      )}

      {!activeElder ? (
        <NouveauCard className="p-6">
          <p className="text-base text-[#495858]">{t.care.noElderSelected}</p>
        </NouveauCard>
      ) : (
        <>
          {/* Daily Medication Checklist */}
          <NouveauCard className="space-y-4 p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xl font-bold text-[#1c2526]">{t.care.todayChecklistHeading}</h2>
              {loadingData && <span className="text-sm text-[#495858]">...</span>}
            </div>
            {(overview?.todayOccurrences ?? []).length === 0 ? (
              <p className="text-base text-[#495858]">{t.care.todayChecklistEmpty}</p>
            ) : (
              <ul className="space-y-3">
                {overview?.todayOccurrences.map((occ) => {
                  const key = `${occ.scheduleId}:${occ.scheduledFor}`;
                  const badgeInfo = occ.log ? logStatusBadge(occ.log.status) : null;
                  const med = medications.find((m) => m.id === occ.medicationId);
                  return (
                    <li
                      key={key}
                      className="space-y-3 rounded-xl border border-[#d6ceb0] bg-[#fffff0] p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="text-lg font-bold text-[#1c2526]">
                            {occ.medicationName} — {occ.dosage}
                            {occ.dosageUnit ? ` ${occ.dosageUnit}` : ""}
                          </p>
                          <p className="font-mono text-sm text-[#495858]">
                            <Clock className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
                            {new Date(occ.scheduledFor).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}{" "}
                            ({occ.timezone})
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {badgeInfo && occ.log ? (
                            <Badge variant={badgeInfo.variant}>
                              <badgeInfo.Icon className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{t.care.logStatuses[occ.log.status]}</span>
                            </Badge>
                          ) : (
                            <Badge variant="warning">
                              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{t.care.followupStatuses.PENDING}</span>
                            </Badge>
                          )}
                          {med && (
                            <NouveauButton
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                setExpandedMedId((prev) => (prev === med.id ? null : med.id))
                              }
                            >
                              {expandedMedId === med.id ? t.care.hideDetails : t.care.viewDetails}
                            </NouveauButton>
                          )}
                        </div>
                      </div>

                      {!occ.log && canManageCare && (
                        <div className="flex flex-wrap items-center gap-2">
                          <Input
                            aria-label={t.care.doseNotesPlaceholder}
                            placeholder={t.care.doseNotesPlaceholder}
                            value={doseNotes[key] ?? ""}
                            onChange={(e) =>
                              setDoseNotes((prev) => ({ ...prev, [key]: e.target.value }))
                            }
                            className="max-w-xs"
                          />
                          <NouveauButton
                            size="sm"
                            onClick={() =>
                              void handleRecordDose(
                                occ.medicationId,
                                occ.scheduleId,
                                occ.scheduledFor,
                                "TAKEN"
                              )
                            }
                          >
                            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                            <span>{t.care.markTaken}</span>
                          </NouveauButton>
                          <NouveauButton
                            size="sm"
                            variant="secondary"
                            onClick={() =>
                              void handleRecordDose(
                                occ.medicationId,
                                occ.scheduleId,
                                occ.scheduledFor,
                                "SKIPPED"
                              )
                            }
                          >
                            <SkipForward className="h-4 w-4" aria-hidden="true" />
                            <span>{t.care.markSkipped}</span>
                          </NouveauButton>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </NouveauCard>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Medication List */}
            <NouveauCard className="space-y-4 p-6">
              <h2 className="text-xl font-bold text-[#1c2526]">{t.nav.medications}</h2>
              {medications.length === 0 ? (
                <p className="text-base text-[#495858]">{t.care.todayChecklistEmpty}</p>
              ) : (
                <ul className="space-y-3">
                  {medications.map((med) => {
                    const { variant, Icon } = medStatusBadge(med.status);
                    return (
                      <li
                        key={med.id}
                        className="space-y-2.5 rounded-xl border border-[#d6ceb0] bg-[#fffff0] p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="text-lg font-bold text-[#1c2526]">
                              {med.name} ({med.dosage}
                              {med.dosageUnit ? ` ${med.dosageUnit}` : ""})
                            </p>
                            {med.prescribedBy && (
                              <p className="text-sm text-[#495858]">
                                {t.care.prescribedByLabel}: {med.prescribedBy}
                              </p>
                            )}
                          </div>
                          <Badge variant={variant}>
                            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{t.care.medStatuses[med.status]}</span>
                          </Badge>
                        </div>

                        {expandedMedId === med.id && (
                          <div className="space-y-1 rounded-lg bg-[#fffdd0]/60 p-3 text-sm text-[#1c2526]">
                            <p>
                              <strong>{t.care.startDateLabel}:</strong> {med.startDate}
                              {med.endDate ? ` · ${t.care.endDateLabel}: ${med.endDate}` : ""}
                            </p>
                            {med.instructions && (
                              <p>
                                <strong>{t.care.instructionsLabel}:</strong> {med.instructions}
                              </p>
                            )}
                            {med.description && <p>{med.description}</p>}
                          </div>
                        )}

                        <div className="flex flex-wrap gap-2">
                          <NouveauButton
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              setExpandedMedId((prev) => (prev === med.id ? null : med.id))
                            }
                          >
                            {expandedMedId === med.id ? t.care.hideDetails : t.care.viewDetails}
                          </NouveauButton>
                          {canManageCare && (
                            <>
                              <NouveauButton
                                size="sm"
                                variant="secondary"
                                onClick={() => startEditMed(med)}
                              >
                                <Edit3 className="h-4 w-4" aria-hidden="true" />
                                <span>{t.care.editMedicationHeading}</span>
                              </NouveauButton>
                              {med.status === "ACTIVE" && (
                                <NouveauButton
                                  size="sm"
                                  variant="outline"
                                  onClick={() =>
                                    setConfirmStatusAction({
                                      medId: med.id,
                                      medName: med.name,
                                      action: "PAUSE",
                                    })
                                  }
                                >
                                  {t.care.pauseMedication}
                                </NouveauButton>
                              )}
                              {med.status === "PAUSED" && (
                                <NouveauButton
                                  size="sm"
                                  onClick={() =>
                                    setConfirmStatusAction({
                                      medId: med.id,
                                      medName: med.name,
                                      action: "RESUME",
                                    })
                                  }
                                >
                                  <PlayCircle className="h-4 w-4" aria-hidden="true" />
                                  <span>{t.care.resumeMedication}</span>
                                </NouveauButton>
                              )}
                              {med.status !== "DISCONTINUED" && (
                                <NouveauButton
                                  size="sm"
                                  variant="destructive"
                                  onClick={() =>
                                    setConfirmStatusAction({
                                      medId: med.id,
                                      medName: med.name,
                                      action: "DISCONTINUE",
                                    })
                                  }
                                >
                                  {t.care.discontinueMedication}
                                </NouveauButton>
                              )}
                              <NouveauButton
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  setConfirmStatusAction({
                                    medId: med.id,
                                    medName: med.name,
                                    action: "DELETE",
                                  })
                                }
                              >
                                Delete
                              </NouveauButton>
                            </>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </NouveauCard>

            {/* Add / Edit Medication Form */}
            {canManageCare && (
              <NouveauCard className="space-y-4 p-6">
                <h2 className="text-xl font-bold text-[#1c2526]">
                  {editingMedId ? t.care.editMedicationHeading : t.care.addMedicationHeading}
                </h2>
                <form onSubmit={(e) => void handleSaveMedication(e)} className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="med-name">{t.care.medicationNameLabel}</Label>
                      <Input
                        id="med-name"
                        required
                        value={medName}
                        onChange={(e) => setMedName(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="med-dosage">{t.care.dosageLabel}</Label>
                      <Input
                        id="med-dosage"
                        required
                        value={medDosage}
                        onChange={(e) => setMedDosage(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="med-unit">{t.care.dosageUnitLabel}</Label>
                      <Input
                        id="med-unit"
                        value={medUnit}
                        onChange={(e) => setMedUnit(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="med-prescriber">{t.care.prescribedByLabel}</Label>
                      <Input
                        id="med-prescriber"
                        value={medPrescriber}
                        onChange={(e) => setMedPrescriber(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="med-start">{t.care.startDateLabel}</Label>
                      <Input
                        id="med-start"
                        type="date"
                        required
                        value={medStartDate}
                        onChange={(e) => setMedStartDate(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="med-end">{t.care.endDateLabel}</Label>
                      <Input
                        id="med-end"
                        type="date"
                        value={medEndDate}
                        onChange={(e) => setMedEndDate(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="med-instructions">{t.care.instructionsLabel}</Label>
                    <Textarea
                      id="med-instructions"
                      value={medInstructions}
                      onChange={(e) => setMedInstructions(e.target.value)}
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <NouveauButton type="submit" disabled={savingMed}>
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {savingMed
                          ? t.common.saving
                          : editingMedId
                            ? t.care.updateMedication
                            : t.care.saveMedication}
                      </span>
                    </NouveauButton>
                    {editingMedId && (
                      <NouveauButton type="button" variant="outline" onClick={resetMedForm}>
                        {t.care.cancelEdit}
                      </NouveauButton>
                    )}
                  </div>
                </form>
              </NouveauCard>
            )}
          </div>

          {/* Schedules + Adherence History */}
          <div className="grid gap-6 lg:grid-cols-2">
            <NouveauCard className="space-y-4 p-6">
              <h2 className="text-xl font-bold text-[#1c2526]">{t.care.schedulesHeading}</h2>
              {schedules.length === 0 ? (
                <p className="text-sm text-[#495858]">{t.care.schedulesEmpty}</p>
              ) : (
                <ul className="space-y-2.5">
                  {schedules.map((s) => {
                    const med = medications.find((m) => m.id === s.medicationId);
                    return (
                      <li
                        key={s.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#d6ceb0] bg-[#fffff0] p-3.5 text-sm"
                      >
                        <div>
                          <p className="font-bold text-[#1c2526]">
                            {med?.name ?? "Medication"} · {t.care.scheduleTypes[s.scheduleType]}
                          </p>
                          <p className="font-mono text-xs text-[#495858]">
                            {s.recurrenceConfig.times.join(", ") || s.scheduledTime} ({s.timezone})
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant={s.isActive ? "success" : "outline"}>
                            {s.isActive ? t.care.medStatuses.ACTIVE : t.care.medStatuses.PAUSED}
                          </Badge>
                          {s.isActive && canManageCare && (
                            <NouveauButton
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                void careService
                                  .deactivateSchedule(activeElder.id, s.id, accessToken!)
                                  .then(() => loadCareData())
                              }
                            >
                              {t.care.deactivateSchedule}
                            </NouveauButton>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}

              {canManageCare && medications.length > 0 && (
                <form
                  onSubmit={(e) => void handleCreateSchedule(e)}
                  className="space-y-3 border-t border-[#d6ceb0] pt-4"
                >
                  <h3 className="text-lg font-bold text-[#1c2526]">{t.care.addScheduleHeading}</h3>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="sched-med">{t.care.medicationNameLabel}</Label>
                      <select
                        id="sched-med"
                        value={schedMedId}
                        onChange={(e) => setSchedMedId(e.target.value)}
                        className="flex min-h-11 w-full rounded-xl border border-[#d6ceb0] bg-[#fffff9] px-3 py-2 text-sm text-[#1c2526]"
                      >
                        {medications.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="sched-type">{t.care.scheduleTypeLabel}</Label>
                      <select
                        id="sched-type"
                        value={schedType}
                        onChange={(e) => setSchedType(e.target.value as ScheduleType)}
                        className="flex min-h-11 w-full rounded-xl border border-[#d6ceb0] bg-[#fffff9] px-3 py-2 text-sm text-[#1c2526]"
                      >
                        {(["DAILY", "MULTIPLE_DAILY", "WEEKDAYS", "CUSTOM"] as const).map(
                          (type) => (
                            <option key={type} value={type}>
                              {t.care.scheduleTypes[type]}
                            </option>
                          )
                        )}
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="sched-time">{t.care.scheduledTimeLabel}</Label>
                      <Input
                        id="sched-time"
                        type="time"
                        required
                        value={schedTime}
                        onChange={(e) => setSchedTime(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="sched-tz">{t.care.timezoneLabel}</Label>
                      <Input
                        id="sched-tz"
                        required
                        value={schedTimezone}
                        onChange={(e) => setSchedTimezone(e.target.value)}
                      />
                    </div>
                  </div>
                  {schedType === "MULTIPLE_DAILY" && (
                    <div className="space-y-1.5">
                      <Label htmlFor="sched-extra-times">{t.care.extraTimesLabel}</Label>
                      <Input
                        id="sched-extra-times"
                        value={schedExtraTimes}
                        onChange={(e) => setSchedExtraTimes(e.target.value)}
                      />
                    </div>
                  )}
                  {schedType === "WEEKDAYS" && (
                    <div className="space-y-1.5">
                      <Label>{t.care.weekdaysLabel}</Label>
                      <div className="flex flex-wrap gap-2">
                        {t.care.weekdaysShort.map((dayLabel, idx) => (
                          <button
                            key={dayLabel}
                            type="button"
                            onClick={() => toggleWeekday(idx)}
                            className={`min-h-11 rounded-xl border px-3 text-sm font-medium ${
                              schedWeekdays.includes(idx)
                                ? "border-[#008080] bg-[#008080] text-[#fffff0]"
                                : "border-[#d6ceb0] bg-[#fffff0] text-[#1c2526]"
                            }`}
                          >
                            {dayLabel}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {schedType === "CUSTOM" && (
                    <div className="space-y-1.5">
                      <Label htmlFor="sched-interval">{t.care.intervalDaysLabel}</Label>
                      <Input
                        id="sched-interval"
                        type="number"
                        min={1}
                        max={365}
                        value={schedIntervalDays}
                        onChange={(e) => setSchedIntervalDays(e.target.value)}
                      />
                    </div>
                  )}
                  <NouveauButton type="submit" disabled={savingSched}>
                    {savingSched ? t.common.saving : t.care.saveSchedule}
                  </NouveauButton>
                </form>
              )}
            </NouveauCard>

            <NouveauCard className="space-y-4 p-6">
              <h2 className="text-xl font-bold text-[#1c2526]">{t.care.historyHeading}</h2>
              {logs.length === 0 ? (
                <p className="text-sm text-[#495858]">{t.care.historyEmpty}</p>
              ) : (
                <ul className="space-y-2.5">
                  {logs.map((entry) => {
                    const med = medications.find((m) => m.id === entry.medicationId);
                    const { variant, Icon } = logStatusBadge(entry.status);
                    return (
                      <li
                        key={entry.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#d6ceb0] bg-[#fffff0] p-3.5 text-sm"
                      >
                        <div>
                          <p className="font-bold text-[#1c2526]">{med?.name ?? "Medication"}</p>
                          <p className="font-mono text-xs text-[#495858]">
                            {new Date(entry.scheduledFor).toLocaleString()}
                          </p>
                          {entry.notes && <p className="text-xs text-[#495858]">{entry.notes}</p>}
                        </div>
                        <Badge variant={variant}>
                          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{t.care.logStatuses[entry.status]}</span>
                        </Badge>
                      </li>
                    );
                  })}
                </ul>
              )}
            </NouveauCard>
          </div>
        </>
      )}
    </div>
  );
}
