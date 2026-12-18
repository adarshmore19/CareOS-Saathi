"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  FilePlus2,
  Info,
  Plus,
} from "lucide-react";
import type {
  ApplicationStatus,
  BenefitApplication,
  ElderDocument,
  GovernmentScheme,
} from "@careos-saathi/shared-types";
import { ElderSwitcher } from "@/components/care/elder-switcher";
import { FloralFrame, NouveauButton, NouveauCard } from "@/components/nouveau";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useWorkspaceSession } from "@/hooks/use-workspace-session";
import { ApiClientError } from "@/lib/api-client";
import { useLanguage } from "@/lib/i18n/language-context";
import { applicationsService } from "@/services/applications.service";
import { documentsService } from "@/services/documents.service";
import { schemesService } from "@/services/schemes.service";

const ALLOWED_NEXT_STATUSES: Record<ApplicationStatus, ApplicationStatus[]> = {
  DRAFT: ["READY_FOR_REVIEW", "SUBMITTED", "WITHDRAWN"],
  READY_FOR_REVIEW: ["DRAFT", "SUBMITTED", "WITHDRAWN"],
  SUBMITTED: [
    "UNDER_REVIEW",
    "ADDITIONAL_INFORMATION_REQUIRED",
    "APPROVED",
    "REJECTED",
    "WITHDRAWN",
  ],
  UNDER_REVIEW: ["ADDITIONAL_INFORMATION_REQUIRED", "APPROVED", "REJECTED", "WITHDRAWN"],
  ADDITIONAL_INFORMATION_REQUIRED: ["READY_FOR_REVIEW", "SUBMITTED", "WITHDRAWN"],
  APPROVED: ["WITHDRAWN"],
  REJECTED: ["DRAFT"],
  WITHDRAWN: ["DRAFT"],
};

function statusBadgeVariant(status: ApplicationStatus) {
  switch (status) {
    case "APPROVED":
      return "success" as const;
    case "REJECTED":
    case "WITHDRAWN":
      return "destructive" as const;
    case "ADDITIONAL_INFORMATION_REQUIRED":
      return "warning" as const;
    case "SUBMITTED":
    case "UNDER_REVIEW":
    case "READY_FOR_REVIEW":
      return "info" as const;
    default:
      return "outline" as const;
  }
}

export function ApplicationsWorkspace() {
  const { loading, accessToken, elders } = useWorkspaceSession();
  const { t } = useLanguage();

  const [selectedElderId, setSelectedElderId] = useState("");
  const [applications, setApplications] = useState<BenefitApplication[]>([]);
  const [schemes, setSchemes] = useState<GovernmentScheme[]>([]);
  const [documents, setDocuments] = useState<ElderDocument[]>([]);

  const [newSchemeId, setNewSchemeId] = useState("");
  const [newNotes, setNewNotes] = useState("");
  const [newFollowupAt, setNewFollowupAt] = useState("");
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);

  const [refNumberByApp, setRefNumberByApp] = useState<Record<string, string>>({});
  const [attachDocByApp, setAttachDocByApp] = useState<Record<string, string>>({});

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const first = elders[0];
    if (!selectedElderId && first) {
      setSelectedElderId(first.id);
    }
  }, [elders, selectedElderId]);

  const activeElder = elders.find((item) => item.id === selectedElderId) ?? null;
  const canManage = activeElder?.permissions?.includes("MANAGE_APPLICATIONS") ?? true;

  const refreshData = useCallback(async () => {
    if (!accessToken || !selectedElderId) return;
    setErrorMessage(null);
    try {
      const [appsRes, schemesRes, docsRes] = await Promise.all([
        applicationsService.listApplications(selectedElderId, accessToken),
        schemesService.listSchemes(accessToken),
        documentsService.listDocuments(selectedElderId, accessToken),
      ]);
      setApplications(appsRes.data);
      setSchemes(schemesRes.data);
      setDocuments(docsRes.data);
      const firstScheme = schemesRes.data[0];
      if (firstScheme && !newSchemeId) {
        setNewSchemeId(firstScheme.id);
      }
    } catch (err) {
      setErrorMessage(err instanceof ApiClientError ? err.message : t.common.unexpectedErrorBody);
    }
  }, [accessToken, selectedElderId, newSchemeId, t.common.unexpectedErrorBody]);

  useEffect(() => {
    void refreshData();
  }, [refreshData]);

  async function handleCreateApplication(e: React.FormEvent) {
    e.preventDefault();
    if (!accessToken || !selectedElderId || !newSchemeId) return;
    setBusy(true);
    setErrorMessage(null);
    setFeedback(null);
    try {
      await applicationsService.createApplication(
        selectedElderId,
        {
          schemeId: newSchemeId,
          documentIds: selectedDocIds,
          nextFollowupAt: newFollowupAt ? new Date(newFollowupAt).toISOString() : null,
          notes: newNotes.trim() || null,
          applicantSnapshot: {
            elderName: activeElder?.fullName ?? null,
            preferredLanguage: activeElder?.preferredLanguage ?? "en",
          },
        },
        accessToken
      );
      setNewNotes("");
      setNewFollowupAt("");
      setSelectedDocIds([]);
      setFeedback("Guided application draft created.");
      await refreshData();
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError ? err.message : "Failed to create application."
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleTransition(appId: string, nextStatus: ApplicationStatus) {
    if (!accessToken || !selectedElderId) return;
    setBusy(true);
    setErrorMessage(null);
    setFeedback(null);
    try {
      await applicationsService.updateApplication(
        selectedElderId,
        appId,
        {
          status: nextStatus,
          externalReferenceNumber: refNumberByApp[appId] || undefined,
          notes: `Status changed to ${nextStatus}.`,
        },
        accessToken
      );
      setFeedback(`Application updated to ${nextStatus}.`);
      await refreshData();
    } catch (err) {
      setErrorMessage(err instanceof ApiClientError ? err.message : "Status update failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleAttachDocument(appId: string) {
    const docId = attachDocByApp[appId];
    if (!accessToken || !selectedElderId || !docId) return;
    setBusy(true);
    setErrorMessage(null);
    try {
      await applicationsService.attachDocument(
        selectedElderId,
        appId,
        { documentId: docId },
        accessToken
      );
      setFeedback("Document attached to application.");
      await refreshData();
    } catch (err) {
      setErrorMessage(err instanceof ApiClientError ? err.message : "Attachment failed.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return <p className="py-8 text-base text-[#495858]">{t.common.loadingWorkspace}</p>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#cfb53b]/60 bg-[#fffdd0] text-[#008080]">
            <ClipboardCheck className="h-6 w-6" aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-3xl font-bold text-[#1c2526]">{t.modules.applicationsTitle}</h1>
            <p className="text-base text-[#495858]">{t.modules.applicationsSubtitle}</p>
          </div>
        </div>
        <ElderSwitcher
          elders={elders}
          selectedElderId={selectedElderId}
          onSelect={setSelectedElderId}
        />
      </div>

      <div className="flex items-start gap-2.5 rounded-xl border border-[#005f9e]/30 bg-[#005f9e]/5 p-4 text-sm text-[#1c2526]">
        <Info className="mt-0.5 h-5 w-5 shrink-0 text-[#005f9e]" aria-hidden="true" />
        <span>{t.modules.manualSubmissionNotice}</span>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-[#800020]/30 bg-[#800020]/5 p-4 text-base text-[#800020]"
        >
          <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-[#008080]/30 bg-[#008080]/5 p-4 text-base text-[#006666]"
        >
          <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{feedback}</span>
        </div>
      )}

      {!selectedElderId ? (
        <NouveauCard className="p-6 text-sm text-[#495858]">{t.care.noElderSelected}</NouveauCard>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {canManage && (
            <div className="lg:col-span-5">
              <FloralFrame>
                <h2 className="mb-4 text-xl font-bold text-[#1c2526]">
                  {t.modules.createApplication}
                </h2>
                <form onSubmit={(e) => void handleCreateApplication(e)} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="app-scheme">Government scheme</Label>
                    <Select
                      id="app-scheme"
                      value={newSchemeId}
                      onChange={(e) => setNewSchemeId(e.target.value)}
                      required
                    >
                      {schemes.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.title}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="app-followup">Next follow-up reminder (optional)</Label>
                    <Input
                      id="app-followup"
                      type="datetime-local"
                      value={newFollowupAt}
                      onChange={(e) => setNewFollowupAt(e.target.value)}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="app-notes">Preparation notes</Label>
                    <Textarea
                      id="app-notes"
                      value={newNotes}
                      onChange={(e) => setNewNotes(e.target.value)}
                      placeholder="Track CSC / Tehsildar visit details"
                    />
                  </div>

                  {documents.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-sm font-medium text-[#1c2526]">
                        Attach elder vault documents
                      </p>
                      <div className="max-h-40 space-y-1.5 overflow-auto rounded-xl border border-[#d6ceb0] p-3">
                        {documents.map((doc) => (
                          <label key={doc.id} className="flex items-center gap-2 text-sm">
                            <input
                              type="checkbox"
                              checked={selectedDocIds.includes(doc.id)}
                              onChange={(e) =>
                                setSelectedDocIds((prev) =>
                                  e.target.checked
                                    ? [...prev, doc.id]
                                    : prev.filter((id) => id !== doc.id)
                                )
                              }
                              className="h-4 w-4 accent-[#008080]"
                            />
                            <span>
                              {doc.title} ({doc.category})
                            </span>
                          </label>
                        ))}
                      </div>
                    </div>
                  )}

                  <NouveauButton type="submit" disabled={busy || !newSchemeId} className="w-full">
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>{t.modules.createApplication}</span>
                  </NouveauButton>
                </form>
              </FloralFrame>
            </div>
          )}

          <div className={canManage ? "space-y-4 lg:col-span-7" : "space-y-4 lg:col-span-12"}>
            {applications.length === 0 ? (
              <NouveauCard className="p-8 text-center text-sm text-[#495858]">
                No applications created for this elder yet. Start a draft from this page or after
                checking eligibility under Government Schemes.
              </NouveauCard>
            ) : (
              applications.map((appItem) => (
                <NouveauCard key={appItem.id} className="space-y-4 p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <Badge variant={statusBadgeVariant(appItem.status)}>{appItem.status}</Badge>
                      <h2 className="mt-2 text-xl font-bold text-[#1c2526]">
                        {appItem.schemeTitle ?? "Benefit Application"}
                      </h2>
                      {appItem.externalReferenceNumber && (
                        <p className="mt-1 font-mono text-xs text-[#008080]">
                          External reference: {appItem.externalReferenceNumber}
                        </p>
                      )}
                    </div>
                    {appItem.officialPortalUrl && (
                      <a
                        href={appItem.officialPortalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#d6ceb0] px-3 text-sm font-medium text-[#008080] hover:bg-[#fffdd0]"
                      >
                        <span>Official portal</span>
                        <ExternalLink className="h-4 w-4" aria-hidden="true" />
                      </a>
                    )}
                  </div>

                  <p className="text-xs text-[#495858]">{appItem.manualSubmissionNotice}</p>

                  <div>
                    <p className="text-sm font-bold text-[#1c2526]">
                      Attached documents ({appItem.attachedDocuments.length})
                    </p>
                    <ul className="mt-1.5 space-y-1 text-sm text-[#495858]">
                      {appItem.attachedDocuments.map((doc) => (
                        <li key={doc.id}>
                          • {doc.documentTitle ?? doc.documentId}{" "}
                          <span className="font-mono text-xs">({doc.documentCategory})</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {canManage && (
                    <div className="space-y-3 rounded-xl border border-[#d6ceb0] bg-[#fffff9] p-4">
                      {documents.length > 0 && (
                        <div className="flex flex-wrap items-end gap-2">
                          <div className="min-w-56 flex-1 space-y-1">
                            <Label htmlFor={`attach-${appItem.id}`}>Attach vault document</Label>
                            <Select
                              id={`attach-${appItem.id}`}
                              value={attachDocByApp[appItem.id] ?? ""}
                              onChange={(e) =>
                                setAttachDocByApp((prev) => ({
                                  ...prev,
                                  [appItem.id]: e.target.value,
                                }))
                              }
                            >
                              <option value="">Choose document...</option>
                              {documents.map((doc) => (
                                <option key={doc.id} value={doc.id}>
                                  {doc.title} ({doc.category})
                                </option>
                              ))}
                            </Select>
                          </div>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy || !attachDocByApp[appItem.id]}
                            onClick={() => void handleAttachDocument(appItem.id)}
                          >
                            <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                            <span>Attach</span>
                          </Button>
                        </div>
                      )}

                      <div className="space-y-1">
                        <Label htmlFor={`ref-${appItem.id}`}>
                          External receipt / acknowledgment number (if submitted externally)
                        </Label>
                        <Input
                          id={`ref-${appItem.id}`}
                          value={
                            refNumberByApp[appItem.id] ?? appItem.externalReferenceNumber ?? ""
                          }
                          onChange={(e) =>
                            setRefNumberByApp((prev) => ({
                              ...prev,
                              [appItem.id]: e.target.value,
                            }))
                          }
                          placeholder="e.g. MH-SETU-2026-00412"
                        />
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {ALLOWED_NEXT_STATUSES[appItem.status].map((nextStatus) => (
                          <Button
                            key={nextStatus}
                            size="sm"
                            variant={nextStatus === "WITHDRAWN" ? "destructive" : "outline"}
                            disabled={busy}
                            onClick={() => void handleTransition(appItem.id, nextStatus)}
                          >
                            Mark {nextStatus.replaceAll("_", " ")}
                          </Button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div>
                    <p className="text-sm font-bold text-[#1c2526]">Status audit history</p>
                    <ul className="mt-1.5 space-y-1 text-xs text-[#495858]">
                      {appItem.history.map((event) => (
                        <li key={event.id} className="font-mono">
                          {new Date(event.createdAt).toLocaleString()} —{" "}
                          {event.fromStatus ? `${event.fromStatus} → ` : ""}
                          <strong>{event.toStatus}</strong>
                          {event.notes ? ` (${event.notes})` : ""}
                        </li>
                      ))}
                    </ul>
                  </div>
                </NouveauCard>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
