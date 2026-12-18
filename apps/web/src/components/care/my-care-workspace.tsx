"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  BellRing,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Edit3,
  Flag,
  HeartHandshake,
  ListChecks,
  Plus,
  RefreshCw,
  XCircle,
} from "lucide-react";
import type {
  Appointment,
  CareNotification,
  CareTask,
  ElderRelationshipsBundle,
  HealthFollowup,
  Reminder,
  TaskPriority,
} from "@careos-saathi/shared-types";
import { ElderSwitcher } from "@/components/care/elder-switcher";
import { NotificationsPanel } from "@/components/care/notifications-panel";
import { FloralFrame, NouveauButton, NouveauCard } from "@/components/nouveau";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useWorkspaceSession } from "@/hooks/use-workspace-session";
import { ApiClientError } from "@/lib/api-client";
import { useLanguage } from "@/lib/i18n/language-context";
import { careService } from "@/services/care.service";
import { identityService } from "@/services/identity.service";

type CareTab = "appointments" | "followups" | "tasks" | "reminders";

export function MyCareWorkspace() {
  const { loading, error, accessToken, profile, elders } = useWorkspaceSession();
  const { t } = useLanguage();

  const [selectedElderId, setSelectedElderId] = useState<string | null>(null);
  const activeElder = elders.find((e) => e.id === selectedElderId) ?? elders[0] ?? null;
  const canManageCare = activeElder?.permissions?.includes("MANAGE_CARE") ?? false;

  const [activeTab, setActiveTab] = useState<CareTab>("appointments");
  const [apptViewMode, setApptViewMode] = useState<"list" | "chronological">("list");

  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [followups, setFollowups] = useState<HealthFollowup[]>([]);
  const [tasks, setTasks] = useState<CareTask[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [notifications, setNotifications] = useState<CareNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [relationships, setRelationships] = useState<ElderRelationshipsBundle | null>(null);

  const [actionError, setActionError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  // Appointment form
  const [editingApptId, setEditingApptId] = useState<string | null>(null);
  const [apptTitle, setApptTitle] = useState("");
  const [apptDoctor, setApptDoctor] = useState("");
  const [apptClinic, setApptClinic] = useState("");
  const [apptType, setApptType] = useState("CHECKUP");
  const [apptWhen, setApptWhen] = useState(() =>
    new Date(Date.now() + 86400000).toISOString().slice(0, 16)
  );
  const [apptLocation, setApptLocation] = useState("");
  const [apptNotes, setApptNotes] = useState("");
  const [expandedApptId, setExpandedApptId] = useState<string | null>(null);
  const [confirmCancelApptId, setConfirmCancelApptId] = useState<string | null>(null);

  // Follow-up form
  const [fuTitle, setFuTitle] = useState("");
  const [fuDescription, setFuDescription] = useState("");
  const [fuDue, setFuDue] = useState(() =>
    new Date(Date.now() + 86400000).toISOString().slice(0, 16)
  );
  const [fuRelatedAppt, setFuRelatedAppt] = useState("");

  // Task form
  const [taskTitle, setTaskTitle] = useState("");
  const [taskCategory, setTaskCategory] = useState("DAILY_CARE");
  const [taskDue, setTaskDue] = useState("");
  const [taskPriority, setTaskPriority] = useState<TaskPriority>("NORMAL");
  const [taskAssignee, setTaskAssignee] = useState("");

  const loadAll = useCallback(async () => {
    if (!accessToken || !activeElder) return;
    setActionError(null);
    try {
      const [apptRes, fuRes, taskRes, remRes, notifRes, unreadRes] = await Promise.all([
        careService.listAppointments(activeElder.id, accessToken),
        careService.listFollowups(activeElder.id, accessToken),
        careService.listCareTasks(activeElder.id, accessToken),
        careService.listReminders(activeElder.id, accessToken),
        careService.listNotifications(accessToken),
        careService.getUnreadCount(accessToken),
      ]);
      setAppointments(apptRes.data.items);
      setFollowups(fuRes.data.items);
      setTasks(taskRes.data.items);
      setReminders(remRes.data.items);
      setNotifications(notifRes.data.items);
      setUnreadCount(unreadRes.data.unreadCount);

      identityService
        .getElderRelationships(activeElder.id, accessToken)
        .then((rel) => setRelationships(rel.data))
        .catch(() => setRelationships(null));
    } catch (err) {
      setActionError(err instanceof ApiClientError ? err.message : t.common.unexpectedErrorBody);
    }
  }, [accessToken, activeElder, t.common.unexpectedErrorBody]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const assigneeOptions: { id: string; label: string }[] = [];
  if (activeElder?.userId) {
    assigneeOptions.push({ id: activeElder.userId, label: `${activeElder.fullName} (ELDER)` });
  }
  for (const fm of relationships?.familyMemberships ?? []) {
    if (fm.status === "ACTIVE") {
      assigneeOptions.push({
        id: fm.familyUserId,
        label: `${fm.familyFullName ?? fm.familyEmail ?? fm.familyUserId} (${fm.permissionLevel})`,
      });
    }
  }
  for (const ca of relationships?.caretakerAssignments ?? []) {
    if (ca.status === "ACTIVE") {
      assigneeOptions.push({
        id: ca.caretakerUserId,
        label: `${ca.caretakerFullName ?? ca.caretakerEmail ?? ca.caretakerUserId} (${ca.permissionLevel})`,
      });
    }
  }

  async function handleSaveAppointment(e: React.FormEvent) {
    e.preventDefault();
    if (!accessToken || !activeElder) return;
    setActionError(null);
    try {
      const payload = {
        title: apptTitle.trim(),
        doctorName: apptDoctor.trim() || null,
        hospitalOrClinic: apptClinic.trim() || null,
        appointmentType: apptType.trim() || "CHECKUP",
        scheduledAt: new Date(apptWhen).toISOString(),
        timezone: "Asia/Kolkata",
        location: apptLocation.trim() || null,
        notes: apptNotes.trim() || null,
      };
      if (editingApptId) {
        await careService.updateAppointment(activeElder.id, editingApptId, payload, accessToken);
      } else {
        await careService.createAppointment(activeElder.id, payload, accessToken);
      }
      setEditingApptId(null);
      setApptTitle("");
      setApptDoctor("");
      setApptClinic("");
      setApptLocation("");
      setApptNotes("");
      await loadAll();
    } catch (err) {
      setActionError(err instanceof ApiClientError ? err.message : t.common.unexpectedErrorBody);
    }
  }

  async function handleSaveFollowup(e: React.FormEvent) {
    e.preventDefault();
    if (!accessToken || !activeElder) return;
    setActionError(null);
    try {
      await careService.createFollowup(
        activeElder.id,
        {
          title: fuTitle.trim(),
          description: fuDescription.trim(),
          dueAt: new Date(fuDue).toISOString(),
          timezone: "Asia/Kolkata",
          relatedAppointmentId: fuRelatedAppt || null,
        },
        accessToken
      );
      setFuTitle("");
      setFuDescription("");
      setFuRelatedAppt("");
      await loadAll();
    } catch (err) {
      setActionError(err instanceof ApiClientError ? err.message : t.common.unexpectedErrorBody);
    }
  }

  async function handleSaveTask(e: React.FormEvent) {
    e.preventDefault();
    if (!accessToken || !activeElder) return;
    setActionError(null);
    try {
      await careService.createCareTask(
        activeElder.id,
        {
          title: taskTitle.trim(),
          category: taskCategory.trim() || "DAILY_CARE",
          dueAt: taskDue ? new Date(taskDue).toISOString() : null,
          timezone: "Asia/Kolkata",
          priority: taskPriority,
          assignedToUserId: taskAssignee || null,
        },
        accessToken
      );
      setTaskTitle("");
      setTaskDue("");
      setTaskAssignee("");
      await loadAll();
    } catch (err) {
      setActionError(err instanceof ApiClientError ? err.message : t.common.unexpectedErrorBody);
    }
  }

  async function handleSyncReminders() {
    if (!accessToken || !activeElder) return;
    setSyncing(true);
    setActionError(null);
    try {
      await careService.syncReminders(activeElder.id, accessToken);
      await loadAll();
    } catch (err) {
      setActionError(err instanceof ApiClientError ? err.message : t.common.unexpectedErrorBody);
    } finally {
      setSyncing(false);
    }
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

  const groupedByDate = appointments.reduce<Record<string, Appointment[]>>((acc, item) => {
    const dayKey = new Date(item.scheduledAt).toLocaleDateString();
    acc[dayKey] = [...(acc[dayKey] ?? []), item];
    return acc;
  }, {});

  return (
    <div className="space-y-8">
      <FloralFrame>
        <div className="space-y-2">
          <Badge variant="default">
            <HeartHandshake className="h-4 w-4" aria-hidden="true" />
            <span>{t.nav.myCare}</span>
          </Badge>
          <h1 className="text-3xl font-bold text-[#1c2526]">{t.care.myCareTitle}</h1>
          <p className="max-w-3xl text-base text-[#495858]">{t.care.myCareSubtitle}</p>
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

      {!activeElder ? (
        <NouveauCard className="p-6">
          <p className="text-base text-[#495858]">{t.care.noElderSelected}</p>
        </NouveauCard>
      ) : (
        <>
          <div role="tablist" aria-label={t.care.myCareTitle} className="flex flex-wrap gap-2">
            {(
              [
                ["appointments", t.care.appointmentsTab, CalendarClock],
                ["followups", t.care.followupsTab, ClipboardCheck],
                ["tasks", t.care.tasksTab, ListChecks],
                ["reminders", t.care.remindersTab, BellRing],
              ] as const
            ).map(([tabId, label, Icon]) => (
              <button
                key={tabId}
                role="tab"
                type="button"
                aria-selected={activeTab === tabId}
                onClick={() => setActiveTab(tabId)}
                className={`inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 py-2 text-base font-medium transition-colors ${
                  activeTab === tabId
                    ? "border-[#008080] bg-[#008080] text-[#fffff0]"
                    : "border-[#d6ceb0] bg-[#fffff0] text-[#1c2526] hover:bg-[#fffdd0]"
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {activeTab === "appointments" && (
            <div className="grid gap-6 lg:grid-cols-2">
              <NouveauCard className="space-y-4 p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-xl font-bold text-[#1c2526]">
                    {t.care.upcomingAppointmentsHeading}
                  </h2>
                  <div className="flex gap-2">
                    <NouveauButton
                      size="sm"
                      variant={apptViewMode === "list" ? "default" : "outline"}
                      onClick={() => setApptViewMode("list")}
                    >
                      {t.care.listViewLabel}
                    </NouveauButton>
                    <NouveauButton
                      size="sm"
                      variant={apptViewMode === "chronological" ? "default" : "outline"}
                      onClick={() => setApptViewMode("chronological")}
                    >
                      {t.care.chronologicalViewLabel}
                    </NouveauButton>
                  </div>
                </div>

                {confirmCancelApptId && (
                  <div
                    role="alertdialog"
                    className="space-y-2 rounded-xl border-2 border-[#800020] bg-[#fae8ec] p-4"
                  >
                    <p className="text-sm font-bold text-[#800020]">{t.care.confirmStatusChange}</p>
                    <div className="flex gap-2">
                      <NouveauButton
                        size="sm"
                        variant="destructive"
                        onClick={() =>
                          void careService
                            .cancelAppointment(activeElder.id, confirmCancelApptId, accessToken!)
                            .then(() => {
                              setConfirmCancelApptId(null);
                              return loadAll();
                            })
                        }
                      >
                        {t.care.confirmActionYes}
                      </NouveauButton>
                      <NouveauButton
                        size="sm"
                        variant="outline"
                        onClick={() => setConfirmCancelApptId(null)}
                      >
                        {t.care.confirmActionCancel}
                      </NouveauButton>
                    </div>
                  </div>
                )}

                {appointments.length === 0 ? (
                  <p className="text-base text-[#495858]">{t.care.upcomingAppointmentsEmpty}</p>
                ) : apptViewMode === "list" ? (
                  <ul className="space-y-3">
                    {appointments.map((appt) => (
                      <li
                        key={appt.id}
                        className="space-y-2.5 rounded-xl border border-[#d6ceb0] bg-[#fffff0] p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="text-lg font-bold text-[#1c2526]">{appt.title}</p>
                            <p className="font-mono text-xs text-[#495858]">
                              {new Date(appt.scheduledAt).toLocaleString()} ({appt.timezone})
                            </p>
                          </div>
                          <Badge
                            variant={
                              appt.status === "COMPLETED"
                                ? "success"
                                : appt.status === "CANCELLED"
                                  ? "destructive"
                                  : "info"
                            }
                          >
                            {t.care.appointmentStatuses[appt.status]}
                          </Badge>
                        </div>

                        {expandedApptId === appt.id && (
                          <div className="space-y-1 rounded-lg bg-[#fffdd0]/60 p-3 text-sm text-[#1c2526]">
                            {appt.doctorName && <p>{appt.doctorName}</p>}
                            {appt.hospitalOrClinic && <p>{appt.hospitalOrClinic}</p>}
                            {appt.location && <p>{appt.location}</p>}
                            {appt.notes && <p>{appt.notes}</p>}
                          </div>
                        )}

                        <div className="flex flex-wrap gap-2">
                          <NouveauButton
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              setExpandedApptId((p) => (p === appt.id ? null : appt.id))
                            }
                          >
                            {expandedApptId === appt.id ? t.care.hideDetails : t.care.viewDetails}
                          </NouveauButton>
                          {canManageCare &&
                            appt.status !== "CANCELLED" &&
                            appt.status !== "COMPLETED" && (
                              <>
                                <NouveauButton
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => {
                                    setEditingApptId(appt.id);
                                    setApptTitle(appt.title);
                                    setApptDoctor(appt.doctorName ?? "");
                                    setApptClinic(appt.hospitalOrClinic ?? "");
                                    setApptType(appt.appointmentType);
                                    setApptLocation(appt.location ?? "");
                                    setApptNotes(appt.notes ?? "");
                                  }}
                                >
                                  <Edit3 className="h-4 w-4" aria-hidden="true" />
                                  <span>{t.common.saveChanges}</span>
                                </NouveauButton>
                                <NouveauButton
                                  size="sm"
                                  onClick={() =>
                                    void careService
                                      .completeAppointment(activeElder.id, appt.id, accessToken!)
                                      .then(() => loadAll())
                                  }
                                >
                                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                                  <span>{t.care.completeAppointment}</span>
                                </NouveauButton>
                                <NouveauButton
                                  size="sm"
                                  variant="destructive"
                                  onClick={() => setConfirmCancelApptId(appt.id)}
                                >
                                  <XCircle className="h-4 w-4" aria-hidden="true" />
                                  <span>{t.care.cancelAppointment}</span>
                                </NouveauButton>
                              </>
                            )}
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="space-y-4">
                    {Object.entries(groupedByDate).map(([day, list]) => (
                      <div key={day} className="space-y-2">
                        <h3 className="font-mono text-sm font-bold text-[#008080]">{day}</h3>
                        <ul className="space-y-2 border-l-2 border-[#cfb53b] pl-4">
                          {list.map((appt) => (
                            <li
                              key={appt.id}
                              className="rounded-xl border border-[#d6ceb0] bg-[#fffff0] p-3"
                            >
                              <p className="font-bold text-[#1c2526]">{appt.title}</p>
                              <p className="text-xs text-[#495858]">
                                {new Date(appt.scheduledAt).toLocaleTimeString()} ·{" "}
                                {t.care.appointmentStatuses[appt.status]}
                              </p>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}
              </NouveauCard>

              {canManageCare && (
                <NouveauCard className="space-y-4 p-6">
                  <h2 className="text-xl font-bold text-[#1c2526]">
                    {t.care.addAppointmentHeading}
                  </h2>
                  <form onSubmit={(e) => void handleSaveAppointment(e)} className="space-y-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="appt-title">{t.care.appointmentTitleLabel}</Label>
                      <Input
                        id="appt-title"
                        required
                        value={apptTitle}
                        onChange={(e) => setApptTitle(e.target.value)}
                      />
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="appt-doctor">{t.care.doctorNameLabel}</Label>
                        <Input
                          id="appt-doctor"
                          value={apptDoctor}
                          onChange={(e) => setApptDoctor(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="appt-clinic">{t.care.clinicLabel}</Label>
                        <Input
                          id="appt-clinic"
                          value={apptClinic}
                          onChange={(e) => setApptClinic(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="appt-type">{t.care.appointmentTypeLabel}</Label>
                        <Input
                          id="appt-type"
                          required
                          value={apptType}
                          onChange={(e) => setApptType(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="appt-when">{t.care.scheduledAtLabel}</Label>
                        <Input
                          id="appt-when"
                          type="datetime-local"
                          required
                          value={apptWhen}
                          onChange={(e) => setApptWhen(e.target.value)}
                        />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="appt-location">{t.care.locationLabel}</Label>
                      <Input
                        id="appt-location"
                        value={apptLocation}
                        onChange={(e) => setApptLocation(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="appt-notes">{t.care.notesLabel}</Label>
                      <Textarea
                        id="appt-notes"
                        value={apptNotes}
                        onChange={(e) => setApptNotes(e.target.value)}
                      />
                    </div>
                    <NouveauButton type="submit">
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      <span>{t.care.saveAppointment}</span>
                    </NouveauButton>
                  </form>
                </NouveauCard>
              )}
            </div>
          )}

          {activeTab === "followups" && (
            <div className="grid gap-6 lg:grid-cols-2">
              <NouveauCard className="space-y-4 p-6">
                <h2 className="text-xl font-bold text-[#1c2526]">
                  {t.care.pendingFollowupsHeading}
                </h2>
                {followups.length === 0 ? (
                  <p className="text-base text-[#495858]">{t.care.pendingFollowupsEmpty}</p>
                ) : (
                  <ul className="space-y-3">
                    {followups.map((fu) => (
                      <li
                        key={fu.id}
                        className="space-y-2 rounded-xl border border-[#d6ceb0] bg-[#fffff0] p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-lg font-bold text-[#1c2526]">{fu.title}</p>
                          <Badge
                            variant={
                              fu.status === "COMPLETED"
                                ? "success"
                                : fu.status === "CANCELLED"
                                  ? "destructive"
                                  : "warning"
                            }
                          >
                            {t.care.followupStatuses[fu.status]}
                          </Badge>
                        </div>
                        <p className="text-sm text-[#495858]">{fu.description}</p>
                        <p className="font-mono text-xs text-[#495858]">
                          {new Date(fu.dueAt).toLocaleString()}
                        </p>
                        {canManageCare && fu.status === "PENDING" && (
                          <div className="flex flex-wrap gap-2">
                            <NouveauButton
                              size="sm"
                              onClick={() =>
                                void careService
                                  .completeFollowup(activeElder.id, fu.id, accessToken!)
                                  .then(() => loadAll())
                              }
                            >
                              {t.care.completeFollowup}
                            </NouveauButton>
                            <NouveauButton
                              size="sm"
                              variant="destructive"
                              onClick={() =>
                                void careService
                                  .cancelFollowup(activeElder.id, fu.id, accessToken!)
                                  .then(() => loadAll())
                              }
                            >
                              {t.care.cancelFollowup}
                            </NouveauButton>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </NouveauCard>

              {canManageCare && (
                <NouveauCard className="space-y-4 p-6">
                  <h2 className="text-xl font-bold text-[#1c2526]">{t.care.addFollowupHeading}</h2>
                  <form onSubmit={(e) => void handleSaveFollowup(e)} className="space-y-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="fu-title">{t.care.followupTitleLabel}</Label>
                      <Input
                        id="fu-title"
                        required
                        value={fuTitle}
                        onChange={(e) => setFuTitle(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="fu-desc">{t.care.followupDescriptionLabel}</Label>
                      <Textarea
                        id="fu-desc"
                        required
                        value={fuDescription}
                        onChange={(e) => setFuDescription(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="fu-due">{t.care.dueAtLabel}</Label>
                      <Input
                        id="fu-due"
                        type="datetime-local"
                        required
                        value={fuDue}
                        onChange={(e) => setFuDue(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="fu-appt">{t.care.relatedAppointmentLabel}</Label>
                      <select
                        id="fu-appt"
                        value={fuRelatedAppt}
                        onChange={(e) => setFuRelatedAppt(e.target.value)}
                        className="flex min-h-11 w-full rounded-xl border border-[#d6ceb0] bg-[#fffff9] px-3 py-2 text-sm text-[#1c2526]"
                      >
                        <option value="">{t.care.unassignedLabel}</option>
                        {appointments.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.title}
                          </option>
                        ))}
                      </select>
                    </div>
                    <NouveauButton type="submit">{t.care.saveFollowup}</NouveauButton>
                  </form>
                </NouveauCard>
              )}
            </div>
          )}

          {activeTab === "tasks" && (
            <div className="grid gap-6 lg:grid-cols-2">
              <NouveauCard className="space-y-4 p-6">
                <h2 className="text-xl font-bold text-[#1c2526]">{t.care.pendingTasksHeading}</h2>
                {tasks.length === 0 ? (
                  <p className="text-base text-[#495858]">{t.care.pendingTasksEmpty}</p>
                ) : (
                  <ul className="space-y-3">
                    {tasks.map((task) => {
                      const canUpdateStatus =
                        canManageCare || (profile?.id && task.assignedToUserId === profile.id);
                      const assigneeLabel =
                        assigneeOptions.find((a) => a.id === task.assignedToUserId)?.label ??
                        t.care.unassignedLabel;
                      return (
                        <li
                          key={task.id}
                          className="space-y-2.5 rounded-xl border border-[#d6ceb0] bg-[#fffff0] p-4"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <p className="text-lg font-bold text-[#1c2526]">{task.title}</p>
                              <p className="text-xs text-[#495858]">
                                {task.category} · {assigneeLabel}
                              </p>
                              {task.dueAt && (
                                <p className="font-mono text-xs text-[#495858]">
                                  {new Date(task.dueAt).toLocaleString()}
                                </p>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge
                                variant={
                                  task.priority === "HIGH"
                                    ? "destructive"
                                    : task.priority === "NORMAL"
                                      ? "info"
                                      : "outline"
                                }
                              >
                                <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>{t.care.priorities[task.priority]}</span>
                              </Badge>
                              <Badge variant={task.status === "COMPLETED" ? "success" : "warning"}>
                                {t.care.taskStatuses[task.status]}
                              </Badge>
                            </div>
                          </div>

                          <div className="flex flex-wrap gap-2">
                            {canUpdateStatus &&
                              (task.status === "PENDING" || task.status === "IN_PROGRESS") && (
                                <>
                                  {task.status === "PENDING" && (
                                    <NouveauButton
                                      size="sm"
                                      variant="secondary"
                                      onClick={() =>
                                        void careService
                                          .changeCareTaskStatus(
                                            activeElder.id,
                                            task.id,
                                            "IN_PROGRESS",
                                            accessToken!
                                          )
                                          .then(() => loadAll())
                                      }
                                    >
                                      {t.care.startTask}
                                    </NouveauButton>
                                  )}
                                  <NouveauButton
                                    size="sm"
                                    onClick={() =>
                                      void careService
                                        .completeCareTask(activeElder.id, task.id, accessToken!)
                                        .then(() => loadAll())
                                    }
                                  >
                                    {t.care.completeTask}
                                  </NouveauButton>
                                </>
                              )}
                            {canManageCare && task.status !== "COMPLETED" && (
                              <NouveauButton
                                size="sm"
                                variant="destructive"
                                onClick={() =>
                                  void careService
                                    .changeCareTaskStatus(
                                      activeElder.id,
                                      task.id,
                                      "CANCELLED",
                                      accessToken!
                                    )
                                    .then(() => loadAll())
                                }
                              >
                                {t.care.cancelTask}
                              </NouveauButton>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </NouveauCard>

              {canManageCare && (
                <NouveauCard className="space-y-4 p-6">
                  <h2 className="text-xl font-bold text-[#1c2526]">{t.care.addTaskHeading}</h2>
                  <form onSubmit={(e) => void handleSaveTask(e)} className="space-y-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="task-title">{t.care.taskTitleLabel}</Label>
                      <Input
                        id="task-title"
                        required
                        value={taskTitle}
                        onChange={(e) => setTaskTitle(e.target.value)}
                      />
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="task-category">{t.care.taskCategoryLabel}</Label>
                        <Input
                          id="task-category"
                          required
                          value={taskCategory}
                          onChange={(e) => setTaskCategory(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="task-priority">{t.care.taskPriorityLabel}</Label>
                        <select
                          id="task-priority"
                          value={taskPriority}
                          onChange={(e) => setTaskPriority(e.target.value as TaskPriority)}
                          className="flex min-h-11 w-full rounded-xl border border-[#d6ceb0] bg-[#fffff9] px-3 py-2 text-sm text-[#1c2526]"
                        >
                          {(["LOW", "NORMAL", "HIGH"] as const).map((p) => (
                            <option key={p} value={p}>
                              {t.care.priorities[p]}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="task-due">{t.care.dueAtLabel}</Label>
                      <Input
                        id="task-due"
                        type="datetime-local"
                        value={taskDue}
                        onChange={(e) => setTaskDue(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="task-assignee">{t.care.taskAssigneeLabel}</Label>
                      <select
                        id="task-assignee"
                        value={taskAssignee}
                        onChange={(e) => setTaskAssignee(e.target.value)}
                        className="flex min-h-11 w-full rounded-xl border border-[#d6ceb0] bg-[#fffff9] px-3 py-2 text-sm text-[#1c2526]"
                      >
                        <option value="">{t.care.unassignedLabel}</option>
                        {assigneeOptions.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <NouveauButton type="submit">{t.care.saveTask}</NouveauButton>
                  </form>
                </NouveauCard>
              )}
            </div>
          )}

          {activeTab === "reminders" && (
            <div className="space-y-6">
              <NouveauCard className="space-y-4 p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-xl font-bold text-[#1c2526]">
                    {t.care.upcomingRemindersHeading}
                  </h2>
                  {canManageCare && (
                    <NouveauButton
                      size="sm"
                      variant="secondary"
                      disabled={syncing}
                      onClick={() => void handleSyncReminders()}
                    >
                      <RefreshCw className="h-4 w-4" aria-hidden="true" />
                      <span>{syncing ? t.care.syncingReminders : t.care.syncRemindersButton}</span>
                    </NouveauButton>
                  )}
                </div>
                {reminders.length === 0 ? (
                  <p className="text-base text-[#495858]">{t.care.upcomingRemindersEmpty}</p>
                ) : (
                  <ul className="space-y-2.5">
                    {reminders.map((rem) => (
                      <li
                        key={rem.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#d6ceb0] bg-[#fffff0] p-3.5 text-sm"
                      >
                        <div>
                          <p className="font-bold text-[#1c2526]">
                            {rem.reminderType} ({rem.deliveryChannel})
                          </p>
                          <p className="font-mono text-xs text-[#495858]">
                            {new Date(rem.scheduledFor).toLocaleString()} ({rem.timezone})
                          </p>
                        </div>
                        <Badge
                          variant={
                            rem.status === "SENT"
                              ? "success"
                              : rem.status === "FAILED" || rem.status === "CANCELLED"
                                ? "destructive"
                                : "warning"
                          }
                        >
                          {t.care.reminderStatuses[rem.status]}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </NouveauCard>

              <NotificationsPanel
                notifications={notifications}
                unreadCount={unreadCount}
                accessToken={accessToken!}
                onUpdated={() => void loadAll()}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
}
