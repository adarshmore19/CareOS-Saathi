"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Archive,
  CheckCircle2,
  Eye,
  FileText,
  RefreshCw,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import type {
  DocumentCategory,
  ElderDocument,
  ElderDocumentDetail,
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
import { documentsService } from "@/services/documents.service";

const DOCUMENT_CATEGORIES: readonly { value: DocumentCategory; label: string }[] = [
  { value: "AADHAAR", label: "Aadhaar Card" },
  { value: "PAN", label: "PAN Card" },
  { value: "VOTER_ID", label: "Voter ID" },
  { value: "INCOME_CERTIFICATE", label: "Income Certificate" },
  { value: "CASTE_CERTIFICATE", label: "Caste Certificate" },
  { value: "DISABILITY_CERTIFICATE", label: "Disability Certificate (UDID)" },
  { value: "MEDICAL_PRESCRIPTION", label: "Medical Prescription" },
  { value: "MEDICAL_REPORT", label: "Medical Report" },
  { value: "PENSION_DOCUMENT", label: "Pension Document" },
  { value: "BANK_DOCUMENT", label: "Bank Passbook / Mandate" },
  { value: "OTHER_GOVERNMENT_DOCUMENT", label: "Other Government Document" },
];

function ocrStatusBadge(status: ElderDocument["ocrStatus"]) {
  switch (status) {
    case "COMPLETED":
      return { variant: "success" as const, label: "OCR Completed" };
    case "FAILED":
      return { variant: "warning" as const, label: "OCR Failed" };
    case "UNSUPPORTED":
      return { variant: "destructive" as const, label: "Unsupported Format" };
    case "PROCESSING":
      return { variant: "info" as const, label: "Processing" };
    default:
      return { variant: "outline" as const, label: "OCR Pending" };
  }
}

export function DocumentsWorkspace() {
  const { loading, accessToken, elders, isDemo } = useWorkspaceSession();
  const { t } = useLanguage();
  const [selectedElderId, setSelectedElderId] = useState("");
  const [documents, setDocuments] = useState<ElderDocument[]>([]);
  const [selectedDoc, setSelectedDoc] = useState<ElderDocumentDetail | null>(null);
  const [previewObjectUrl, setPreviewObjectUrl] = useState<string | null>(null);
  const [previewMimeType, setPreviewMimeType] = useState<string | null>(null);

  const [categoryFilter, setCategoryFilter] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [expiringOnly, setExpiringOnly] = useState(false);

  const [uploadTitle, setUploadTitle] = useState("");
  const [uploadCategory, setUploadCategory] = useState<DocumentCategory>("AADHAAR");
  const [uploadDescription, setUploadDescription] = useState("");
  const [uploadIssueDate, setUploadIssueDate] = useState("");
  const [uploadExpiryDate, setUploadExpiryDate] = useState("");
  const [runOcrOnUpload, setRunOcrOnUpload] = useState(true);
  const [uploadFile, setUploadFile] = useState<File | null>(null);

  const [verifiedName, setVerifiedName] = useState("");
  const [verifiedRefHint, setVerifiedRefHint] = useState("");
  const [verifiedIncome, setVerifiedIncome] = useState("");
  const [verifiedDisability, setVerifiedDisability] = useState("");
  const [verifiedNotes, setVerifiedNotes] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const first = elders[0];
    if (!selectedElderId && first) {
      setSelectedElderId(first.id);
    }
  }, [elders, selectedElderId]);

  useEffect(() => {
    return () => {
      if (previewObjectUrl) {
        URL.revokeObjectURL(previewObjectUrl);
      }
    };
  }, [previewObjectUrl]);

  const activeElder = elders.find((item) => item.id === selectedElderId) ?? null;
  const canManage = activeElder?.permissions?.includes("MANAGE_DOCUMENTS") ?? true;

  const refreshDocuments = useCallback(async () => {
    if (!accessToken || !selectedElderId) return;
    setErrorMessage(null);
    try {
      const res = await documentsService.listDocuments(selectedElderId, accessToken, {
        category: categoryFilter || undefined,
        q: searchQuery || undefined,
        expiringWithinDays: expiringOnly ? 30 : undefined,
      });
      setDocuments(res.data);
    } catch (err) {
      setErrorMessage(err instanceof ApiClientError ? err.message : t.common.unexpectedErrorBody);
    }
  }, [
    accessToken,
    selectedElderId,
    categoryFilter,
    searchQuery,
    expiringOnly,
    t.common.unexpectedErrorBody,
  ]);

  useEffect(() => {
    void refreshDocuments();
  }, [refreshDocuments]);

  function hydrateVerifiedInputs(doc: ElderDocumentDetail) {
    const merged = { ...doc.ocrExtractedFields, ...doc.verifiedFields };
    setVerifiedName(typeof merged.holderName === "string" ? merged.holderName : "");
    setVerifiedRefHint(
      typeof merged.referenceHint === "string"
        ? merged.referenceHint
        : typeof merged.pan_masked === "string"
          ? merged.pan_masked
          : typeof merged.aadhaar_last4 === "string"
            ? `XXXX-${merged.aadhaar_last4}`
            : ""
    );
    const inc = merged.incomeAmountInr ?? merged.income_amount_detected;
    setVerifiedIncome(inc !== undefined && inc !== null ? String(inc) : "");
    const dis = merged.disabilityPercent ?? merged.disability_percent_detected;
    setVerifiedDisability(dis !== undefined && dis !== null ? String(dis) : "");
    setVerifiedNotes(typeof merged.reviewNotes === "string" ? merged.reviewNotes : "");
  }

  async function openDocumentDetail(docId: string) {
    if (!accessToken || !selectedElderId) return;
    setErrorMessage(null);
    setBusyAction(true);
    try {
      const res = await documentsService.getDocument(selectedElderId, docId, accessToken);
      setSelectedDoc(res.data);
      hydrateVerifiedInputs(res.data);
      if (previewObjectUrl) {
        URL.revokeObjectURL(previewObjectUrl);
        setPreviewObjectUrl(null);
      }
      setPreviewMimeType(null);
    } catch (err) {
      setErrorMessage(err instanceof ApiClientError ? err.message : t.common.unexpectedErrorBody);
    } finally {
      setBusyAction(false);
    }
  }

  async function handleLoadPreview() {
    if (!accessToken || !selectedElderId || !selectedDoc) return;
    setBusyAction(true);
    setErrorMessage(null);
    try {
      const { blob, mimeType } = await documentsService.fetchContentBlob(
        selectedElderId,
        selectedDoc.id,
        accessToken
      );
      if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
      const url = URL.createObjectURL(blob);
      setPreviewObjectUrl(url);
      setPreviewMimeType(mimeType);
    } catch (err) {
      setErrorMessage(err instanceof ApiClientError ? err.message : "Unable to load preview.");
    } finally {
      setBusyAction(false);
    }
  }

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!accessToken || !selectedElderId || !uploadFile) {
      setErrorMessage("Select a document file and enter a title first.");
      return;
    }
    setSubmitting(true);
    setErrorMessage(null);
    setFeedback(null);
    try {
      const res = await documentsService.uploadDocument(
        selectedElderId,
        {
          file: uploadFile,
          title: uploadTitle.trim() || uploadFile.name,
          category: uploadCategory,
          description: uploadDescription.trim() || undefined,
          issueDate: uploadIssueDate || undefined,
          expiryDate: uploadExpiryDate || undefined,
          runOcr: runOcrOnUpload,
        },
        accessToken
      );
      setUploadTitle("");
      setUploadDescription("");
      setUploadIssueDate("");
      setUploadExpiryDate("");
      setUploadFile(null);
      setSelectedDoc(res.data);
      hydrateVerifiedInputs(res.data);
      setFeedback("Document uploaded and recorded in vault.");
      await refreshDocuments();
    } catch (err) {
      setErrorMessage(err instanceof ApiClientError ? err.message : "Upload failed.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRerunOcr() {
    if (!accessToken || !selectedElderId || !selectedDoc) return;
    setBusyAction(true);
    setErrorMessage(null);
    try {
      const res = await documentsService.rerunOcr(selectedElderId, selectedDoc.id, accessToken);
      setSelectedDoc(res.data);
      hydrateVerifiedInputs(res.data);
      setFeedback("OCR extraction refreshed.");
      await refreshDocuments();
    } catch (err) {
      setErrorMessage(err instanceof ApiClientError ? err.message : "OCR refresh failed.");
    } finally {
      setBusyAction(false);
    }
  }

  async function handleVerifyFields(e: React.FormEvent) {
    e.preventDefault();
    if (!accessToken || !selectedElderId || !selectedDoc) return;
    setBusyAction(true);
    setErrorMessage(null);
    try {
      const res = await documentsService.verifyFields(
        selectedElderId,
        selectedDoc.id,
        {
          markVerified: true,
          verifiedFields: {
            holderName: verifiedName.trim() || null,
            referenceHint: verifiedRefHint.trim() || null,
            incomeAmountInr: verifiedIncome ? Number(verifiedIncome) : null,
            disabilityPercent: verifiedDisability ? Number(verifiedDisability) : null,
            reviewNotes: verifiedNotes.trim() || null,
          },
        },
        accessToken
      );
      setSelectedDoc(res.data);
      setFeedback("Reviewed fields verified and saved (raw OCR text preserved).");
      await refreshDocuments();
    } catch (err) {
      setErrorMessage(err instanceof ApiClientError ? err.message : "Failed to save fields.");
    } finally {
      setBusyAction(false);
    }
  }

  async function handleArchiveOrDelete(docId: string, archiveOnly: boolean) {
    if (!accessToken || !selectedElderId) return;
    setBusyAction(true);
    setErrorMessage(null);
    try {
      if (archiveOnly) {
        await documentsService.updateMetadata(
          selectedElderId,
          docId,
          { isArchived: true },
          accessToken
        );
        setFeedback("Document archived.");
      } else {
        await documentsService.deleteDocument(selectedElderId, docId, accessToken);
        setSelectedDoc(null);
        setFeedback("Document deleted permanently.");
      }
      await refreshDocuments();
    } catch (err) {
      setErrorMessage(err instanceof ApiClientError ? err.message : "Operation failed.");
    } finally {
      setBusyAction(false);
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
            <FileText className="h-6 w-6" aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-3xl font-bold text-[#1c2526]">{t.modules.documentsTitle}</h1>
            <p className="text-base text-[#495858]">{t.modules.documentsSubtitle}</p>
          </div>
        </div>
        <ElderSwitcher
          elders={elders}
          selectedElderId={selectedElderId}
          onSelect={setSelectedElderId}
        />
      </div>

      {isDemo && (
        <div
          role="note"
          className="rounded-xl border border-[#cfb53b] bg-[#fffdd0]/70 p-3.5 text-sm text-[#495858]"
        >
          {t.demo.ocrSimulationNotice}
        </div>
      )}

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
        <NouveauCard className="p-6">
          <p className="text-base text-[#495858]">{t.care.noElderSelected}</p>
        </NouveauCard>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-5">
            {canManage && (
              <FloralFrame>
                <h2 className="mb-4 text-xl font-bold text-[#1c2526]">
                  {t.modules.uploadDocumentHeading}
                </h2>
                <form onSubmit={(e) => void handleUpload(e)} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="doc-title">Document title</Label>
                    <Input
                      id="doc-title"
                      required
                      value={uploadTitle}
                      onChange={(e) => setUploadTitle(e.target.value)}
                      placeholder="e.g. Maharashtra Income Certificate 2026"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="doc-category">Category</Label>
                    <Select
                      id="doc-category"
                      value={uploadCategory}
                      onChange={(e) => setUploadCategory(e.target.value as DocumentCategory)}
                    >
                      {DOCUMENT_CATEGORIES.map((cat) => (
                        <option key={cat.value} value={cat.value}>
                          {cat.label}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="doc-issue">Issue date (optional)</Label>
                      <Input
                        id="doc-issue"
                        type="date"
                        value={uploadIssueDate}
                        onChange={(e) => setUploadIssueDate(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="doc-expiry">Expiry date (optional)</Label>
                      <Input
                        id="doc-expiry"
                        type="date"
                        value={uploadExpiryDate}
                        onChange={(e) => setUploadExpiryDate(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="doc-file">File (PDF, JPEG, PNG, WEBP up to 10 MiB)</Label>
                    <Input
                      id="doc-file"
                      type="file"
                      accept=".pdf,image/jpeg,image/png,image/webp"
                      required
                      onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="doc-desc">Notes (optional)</Label>
                    <Textarea
                      id="doc-desc"
                      value={uploadDescription}
                      onChange={(e) => setUploadDescription(e.target.value)}
                      placeholder="Issuing Tehsildar / doctor note"
                    />
                  </div>

                  <label className="flex min-h-11 items-center gap-2.5 text-sm font-medium text-[#1c2526]">
                    <input
                      type="checkbox"
                      checked={runOcrOnUpload}
                      onChange={(e) => setRunOcrOnUpload(e.target.checked)}
                      className="h-5 w-5 accent-[#008080]"
                    />
                    <span>{t.modules.runOcrNow}</span>
                  </label>

                  <NouveauButton type="submit" disabled={submitting} className="w-full">
                    <Upload className="h-4 w-4" aria-hidden="true" />
                    <span>{submitting ? t.common.saving : "Upload document"}</span>
                  </NouveauButton>
                </form>
              </FloralFrame>
            )}

            <NouveauCard className="space-y-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xl font-bold text-[#1c2526]">
                  Stored documents ({documents.length})
                </h2>
                <Button variant="outline" size="sm" onClick={() => void refreshDocuments()}>
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  <span>{t.common.refresh}</span>
                </Button>
              </div>

              <div className="space-y-3">
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#667373]"
                    aria-hidden="true"
                  />
                  <Input
                    aria-label={t.modules.searchDocumentsPlaceholder}
                    placeholder={t.modules.searchDocumentsPlaceholder}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-10"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <Select
                    aria-label="Filter by document category"
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                  >
                    <option value="">All categories</option>
                    {DOCUMENT_CATEGORIES.map((cat) => (
                      <option key={cat.value} value={cat.value}>
                        {cat.label}
                      </option>
                    ))}
                  </Select>
                  <label className="flex min-h-11 items-center gap-2 rounded-xl border border-[#d6ceb0] px-3 text-sm">
                    <input
                      type="checkbox"
                      checked={expiringOnly}
                      onChange={(e) => setExpiringOnly(e.target.checked)}
                      className="h-4 w-4 accent-[#008080]"
                    />
                    <span>Expiring within 30 days</span>
                  </label>
                </div>
              </div>

              {documents.length === 0 ? (
                <p className="rounded-xl border border-dashed border-[#d6ceb0] p-5 text-center text-sm text-[#495858]">
                  No documents found for this elder profile.
                </p>
              ) : (
                <ul className="space-y-3">
                  {documents.map((doc) => {
                    const ocrBadge = ocrStatusBadge(doc.ocrStatus);
                    const selected = selectedDoc?.id === doc.id;
                    return (
                      <li
                        key={doc.id}
                        className={`rounded-xl border p-4 transition-colors ${
                          selected
                            ? "border-[#008080] bg-[#fffdd0]/70"
                            : "border-[#d6ceb0] bg-[#fffff0]"
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="text-base font-bold text-[#1c2526]">{doc.title}</p>
                            <p className="font-mono text-xs text-[#495858]">
                              {doc.category} · {doc.fileName}
                            </p>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            <Badge variant={ocrBadge.variant}>{ocrBadge.label}</Badge>
                            {doc.isVerifiedByUser && (
                              <Badge variant="success">{t.modules.verifiedBadge}</Badge>
                            )}
                            {doc.isExpired && <Badge variant="destructive">Expired</Badge>}
                            {!doc.isExpired && doc.isExpiringSoon && (
                              <Badge variant="warning">Expiring soon</Badge>
                            )}
                          </div>
                        </div>

                        <div className="mt-3 flex flex-wrap gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void openDocumentDetail(doc.id)}
                          >
                            <Eye className="h-4 w-4" aria-hidden="true" />
                            <span>Inspect &amp; OCR</span>
                          </Button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </NouveauCard>
          </div>

          <div className="space-y-6 lg:col-span-7">
            {!selectedDoc ? (
              <NouveauCard className="p-8 text-center">
                <FileText className="mx-auto h-10 w-10 text-[#008080]" aria-hidden="true" />
                <h2 className="mt-3 text-xl font-bold text-[#1c2526]">Select a document</h2>
                <p className="mt-1 text-sm text-[#495858]">
                  Choose a stored document on the left to preview the file, inspect original OCR
                  text, verify extracted values, or view modification history.
                </p>
              </NouveauCard>
            ) : (
              <NouveauCard className="space-y-6 p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <h2 className="text-2xl font-bold text-[#1c2526]">{selectedDoc.title}</h2>
                    <p className="font-mono text-xs text-[#495858]">
                      {selectedDoc.category} · {(selectedDoc.fileSizeBytes / 1024).toFixed(1)} KB ·
                      Provider: {selectedDoc.ocrProvider ?? "None"}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busyAction}
                      onClick={() => void handleLoadPreview()}
                    >
                      <Eye className="h-4 w-4" aria-hidden="true" />
                      <span>Load preview</span>
                    </Button>
                    {canManage && (
                      <>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={busyAction}
                          onClick={() => void handleRerunOcr()}
                        >
                          <RefreshCw className="h-4 w-4" aria-hidden="true" />
                          <span>{t.modules.rerunOcr}</span>
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={busyAction}
                          onClick={() => void handleArchiveOrDelete(selectedDoc.id, true)}
                        >
                          <Archive className="h-4 w-4" aria-hidden="true" />
                          <span>Archive</span>
                        </Button>
                        <Button
                          variant="destructive"
                          size="sm"
                          disabled={busyAction}
                          onClick={() => void handleArchiveOrDelete(selectedDoc.id, false)}
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                          <span>Delete</span>
                        </Button>
                      </>
                    )}
                  </div>
                </div>

                {!selectedDoc.isVerifiedByUser && (
                  <div className="flex items-start gap-2.5 rounded-xl border border-[#cfb53b] bg-[#fffdd0] p-4 text-sm text-[#1c2526]">
                    <AlertTriangle
                      className="mt-0.5 h-5 w-5 shrink-0 text-[#800020]"
                      aria-hidden="true"
                    />
                    <span>{t.modules.unverifiedOcrNotice}</span>
                  </div>
                )}

                {selectedDoc.ocrError && (
                  <div className="rounded-xl border border-[#800020]/30 bg-[#800020]/5 p-4 text-sm text-[#800020]">
                    OCR notice: {selectedDoc.ocrError}
                  </div>
                )}

                {previewObjectUrl && (
                  <div className="space-y-2 rounded-xl border border-[#d6ceb0] bg-[#fffff9] p-4">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-bold text-[#1c2526]">Document Preview</p>
                      <a
                        href={previewObjectUrl}
                        download={selectedDoc.fileName}
                        className="text-sm font-medium text-[#008080] underline"
                      >
                        Download original file
                      </a>
                    </div>
                    {previewMimeType === "application/pdf" ? (
                      <iframe
                        src={previewObjectUrl}
                        title={selectedDoc.title}
                        className="h-80 w-full rounded-lg border border-[#d6ceb0]"
                      />
                    ) : (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={previewObjectUrl}
                        alt={selectedDoc.title}
                        className="max-h-80 w-auto rounded-lg border border-[#d6ceb0] object-contain"
                      />
                    )}
                  </div>
                )}

                <div className="space-y-2">
                  <h3 className="text-lg font-bold text-[#1c2526]">
                    Original OCR Extracted Text (Read-only)
                  </h3>
                  <pre className="max-h-52 overflow-auto whitespace-pre-wrap rounded-xl border border-[#d6ceb0] bg-[#fffff9] p-4 font-mono text-xs text-[#1c2526]">
                    {selectedDoc.ocrRawText || "No extracted text recorded yet."}
                  </pre>
                </div>

                {canManage && (
                  <form
                    onSubmit={(e) => void handleVerifyFields(e)}
                    className="space-y-4 rounded-xl border border-[#d6ceb0] bg-[#fffff9] p-4"
                  >
                    <h3 className="text-lg font-bold text-[#1c2526]">
                      Manual Review &amp; Structured Corrections
                    </h3>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <Label htmlFor="ver-name">Holder name</Label>
                        <Input
                          id="ver-name"
                          value={verifiedName}
                          onChange={(e) => setVerifiedName(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="ver-ref">Document reference / masked ID</Label>
                        <Input
                          id="ver-ref"
                          value={verifiedRefHint}
                          onChange={(e) => setVerifiedRefHint(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="ver-inc">Detected / confirmed income (INR)</Label>
                        <Input
                          id="ver-inc"
                          type="number"
                          min={0}
                          value={verifiedIncome}
                          onChange={(e) => setVerifiedIncome(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="ver-dis">Disability percentage (%)</Label>
                        <Input
                          id="ver-dis"
                          type="number"
                          min={0}
                          max={100}
                          value={verifiedDisability}
                          onChange={(e) => setVerifiedDisability(e.target.value)}
                        />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="ver-notes">Verification notes</Label>
                      <Input
                        id="ver-notes"
                        value={verifiedNotes}
                        onChange={(e) => setVerifiedNotes(e.target.value)}
                      />
                    </div>
                    <NouveauButton type="submit" disabled={busyAction}>
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      <span>{t.modules.verifyFieldsButton}</span>
                    </NouveauButton>
                  </form>
                )}

                <div className="space-y-2">
                  <h3 className="text-lg font-bold text-[#1c2526]">Modification History</h3>
                  <ul className="space-y-2">
                    {selectedDoc.history.map((item) => (
                      <li
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#d6ceb0] bg-[#fffff0] px-3 py-2 text-sm"
                      >
                        <span>
                          <strong className="font-mono text-xs text-[#008080]">
                            {item.eventType}
                          </strong>{" "}
                          — {item.summary}
                        </span>
                        <span className="font-mono text-xs text-[#495858]">
                          {new Date(item.createdAt).toLocaleString()}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </NouveauCard>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
