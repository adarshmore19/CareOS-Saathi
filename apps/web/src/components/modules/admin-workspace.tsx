"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertCircle,
  BarChart3,
  Bell,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  Plus,
  ShieldCheck,
  Users,
} from "lucide-react";
import type {
  AdminAuditLogItem,
  AdminOverview,
  ApplicationStatus,
  BenefitApplication,
  CareNotification,
  ElderDocument,
  ElderProfile,
  GovernmentScheme,
  ProfileSummary,
} from "@careos-saathi/shared-types";
import type { DemoActivityLogItem, DemoAdminAnalytics } from "@/demo";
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
import { adminService } from "@/services/admin.service";

type AdminTab = "schemes" | "users" | "applications" | "documents" | "activity";

export function AdminWorkspace() {
  const { loading, accessToken, profile, isDemo } = useWorkspaceSession();
  const { t } = useLanguage();

  const [activeTab, setActiveTab] = useState<AdminTab>("schemes");
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [schemes, setSchemes] = useState<GovernmentScheme[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLogItem[]>([]);

  // Demo-extended governance records (loaded only in Demo Mode)
  const [analytics, setAnalytics] = useState<DemoAdminAnalytics | null>(null);
  const [users, setUsers] = useState<ProfileSummary[]>([]);
  const [elders, setElders] = useState<ElderProfile[]>([]);
  const [applications, setApplications] = useState<BenefitApplication[]>([]);
  const [documents, setDocuments] = useState<ElderDocument[]>([]);
  const [notifications, setNotifications] = useState<CareNotification[]>([]);
  const [activityFeed, setActivityFeed] = useState<DemoActivityLogItem[]>([]);

  const [slug, setSlug] = useState("");
  const [title, setTitle] = useState("");
  const [authority, setAuthority] = useState("");
  const [authorityLevel, setAuthorityLevel] = useState<"STATE" | "CENTRAL">("STATE");
  const [stateCode, setStateCode] = useState("MH");
  const [sourceUrl, setSourceUrl] = useState("https://sjsa.maharashtra.gov.in/");
  const [description, setDescription] = useState("");
  const [benefitsSummary, setBenefitsSummary] = useState("");
  const [applicationProcess, setApplicationProcess] = useState("");

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isAdmin = Boolean(profile?.roles.includes("ADMIN"));

  const loadAdminData = useCallback(async () => {
    if (!accessToken || !isAdmin) return;
    setErrorMessage(null);
    try {
      const [ovRes, scRes, alRes] = await Promise.all([
        adminService.getOverview(accessToken),
        adminService.listSchemes(accessToken),
        adminService.listAuditLogs(accessToken),
      ]);
      setOverview(ovRes.data);
      setSchemes(scRes.data);
      setAuditLogs(alRes.data);

      if (isDemo) {
        const [anRes, usRes, elRes, appRes, docRes, notifRes, actRes] = await Promise.all([
          adminService.getAnalytics(accessToken),
          adminService.listUsers(accessToken),
          adminService.listElders(accessToken),
          adminService.listApplications(accessToken),
          adminService.listDocuments(accessToken),
          adminService.listNotifications(accessToken),
          adminService.listActivity(accessToken),
        ]);
        setAnalytics(anRes.data);
        setUsers(usRes.data);
        setElders(elRes.data);
        setApplications(appRes.data);
        setDocuments(docRes.data);
        setNotifications(notifRes.data);
        setActivityFeed(actRes.data);
      }
    } catch (err) {
      setErrorMessage(err instanceof ApiClientError ? err.message : t.common.unexpectedErrorBody);
    }
  }, [accessToken, isAdmin, isDemo, t.common.unexpectedErrorBody]);

  useEffect(() => {
    void loadAdminData();
  }, [loadAdminData]);

  async function handleCreateScheme(e: React.FormEvent) {
    e.preventDefault();
    if (!accessToken) return;
    setBusy(true);
    setErrorMessage(null);
    setFeedback(null);
    try {
      await adminService.createScheme(
        {
          slug: slug.trim().toLowerCase(),
          title: title.trim(),
          authority: authority.trim(),
          authorityLevel,
          stateCode: stateCode.trim() || null,
          category: "SENIOR_CITIZEN_WELFARE",
          description: description.trim(),
          benefitsSummary: benefitsSummary.trim(),
          applicationProcess: applicationProcess.trim(),
          officialSourceUrl: sourceUrl.trim(),
          requiredDocumentCategories: ["AADHAAR"],
          eligibilityRules: [
            {
              rule_id: "age-60",
              field: "age",
              operator: "gte",
              value: 60,
              mandatory: true,
              label: "Senior citizen aged 60+",
              source: authority.trim(),
            },
          ],
          isVerified: true,
          sourceType: "ADMIN_MANAGED",
          isActive: true,
        },
        accessToken
      );
      setSlug("");
      setTitle("");
      setAuthority("");
      setDescription("");
      setBenefitsSummary("");
      setApplicationProcess("");
      setFeedback("Curated scheme created cleanly.");
      await loadAdminData();
    } catch (err) {
      setErrorMessage(err instanceof ApiClientError ? err.message : "Failed to create scheme.");
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleActive(scheme: GovernmentScheme) {
    if (!accessToken) return;
    setBusy(true);
    try {
      await adminService.updateScheme(scheme.id, { isActive: !scheme.isActive }, accessToken);
      await loadAdminData();
    } catch (err) {
      setErrorMessage(err instanceof ApiClientError ? err.message : "Failed to toggle scheme.");
    } finally {
      setBusy(false);
    }
  }

  async function handleReviewApplication(appId: string, nextStatus: ApplicationStatus) {
    if (!accessToken) return;
    setBusy(true);
    setFeedback(null);
    setErrorMessage(null);
    try {
      await adminService.reviewApplication(
        appId,
        { status: nextStatus, notes: `Reviewed in Demo Admin Console -> ${nextStatus}` },
        accessToken
      );
      setFeedback(`Demo application status updated to ${nextStatus}.`);
      await loadAdminData();
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError ? err.message : "Failed to update application."
      );
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return <p className="py-8 text-base text-[#495858]">{t.common.loadingWorkspace}</p>;
  }

  if (!isAdmin) {
    return (
      <NouveauCard className="space-y-3 p-6">
        <h1 className="text-2xl font-bold text-[#1c2526]">{t.modules.adminTitle}</h1>
        <p className="text-base text-[#800020]">
          Administrator role is required to inspect system governance controls. Backend API
          endpoints reject non-admin callers with HTTP 403.
        </p>
      </NouveauCard>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#cfb53b]/60 bg-[#fffdd0] text-[#008080]">
          <ShieldCheck className="h-6 w-6" aria-hidden="true" />
        </span>
        <div>
          <h1 className="text-3xl font-bold text-[#1c2526]">{t.modules.adminTitle}</h1>
          <p className="text-base text-[#495858]">{t.modules.adminSubtitle}</p>
        </div>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-[#800020]/30 bg-[#800020]/5 p-4 text-[#800020]"
        >
          <AlertCircle className="mr-2 inline h-4 w-4" aria-hidden="true" />
          {errorMessage}
        </div>
      )}
      {feedback && (
        <div
          role="status"
          className="rounded-xl border border-[#008080]/30 bg-[#008080]/5 p-4 text-[#006666]"
        >
          <CheckCircle2 className="mr-2 inline h-4 w-4" aria-hidden="true" />
          {feedback}
        </div>
      )}

      {overview && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <NouveauCard className="p-4">
            <p className="text-xs uppercase text-[#495858]">Registered Profiles / Elders</p>
            <p className="mt-1 text-2xl font-bold text-[#1c2526]">
              {overview.totalProfiles} / {overview.totalElders}
            </p>
          </NouveauCard>
          <NouveauCard className="p-4">
            <p className="text-xs uppercase text-[#495858]">Verified / Total Schemes</p>
            <p className="mt-1 text-2xl font-bold text-[#1c2526]">
              {overview.verifiedSchemes} / {overview.totalSchemes}
            </p>
          </NouveauCard>
          <NouveauCard className="p-4">
            <p className="text-xs uppercase text-[#495858]">Documents / Applications</p>
            <p className="mt-1 text-2xl font-bold text-[#1c2526]">
              {overview.totalDocuments} / {overview.totalApplications}
            </p>
          </NouveauCard>
          <NouveauCard className="p-4">
            <p className="text-xs uppercase text-[#495858]">Providers</p>
            <p className="mt-1 font-mono text-xs text-[#008080]">
              {overview.storageMode} · {overview.ocrProvider} · {overview.voiceProvider}
            </p>
          </NouveauCard>
        </div>
      )}

      {isDemo && analytics && (
        <NouveauCard className="space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-[#008080]" aria-hidden="true" />
              <h2 className="text-lg font-bold text-[#1c2526]">
                Simulated Platform Analytics &amp; Operations
              </h2>
            </div>
            <Badge variant="success">Simulated Health: All Local Services OK</Badge>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-sm">
            <div className="rounded-xl border border-[#d6ceb0] bg-[#fffff0] p-3">
              <p className="text-xs text-[#495858]">Active Medications</p>
              <p className="font-mono text-xl font-bold text-[#008080]">
                {analytics.activeMedications}
              </p>
            </div>
            <div className="rounded-xl border border-[#d6ceb0] bg-[#fffff0] p-3">
              <p className="text-xs text-[#495858]">Scheduled Appointments</p>
              <p className="font-mono text-xl font-bold text-[#005f9e]">
                {analytics.upcomingAppointments}
              </p>
            </div>
            <div className="rounded-xl border border-[#d6ceb0] bg-[#fffff0] p-3">
              <p className="text-xs text-[#495858]">Open Care Tasks</p>
              <p className="font-mono text-xl font-bold text-[#1c2526]">
                {analytics.openCareTasks}
              </p>
            </div>
            <div className="rounded-xl border border-[#d6ceb0] bg-[#fffff0] p-3">
              <p className="text-xs text-[#495858]">Pending Invitations</p>
              <p className="font-mono text-xl font-bold text-[#800020]">
                {analytics.pendingInvitations}
              </p>
            </div>
          </div>

          <div
            role="tablist"
            aria-label="Demo admin management sections"
            className="flex flex-wrap gap-2 border-t border-[#d6ceb0] pt-3"
          >
            {(
              [
                { id: "schemes", label: "Schemes & Audits", Icon: ShieldCheck },
                {
                  id: "users",
                  label: `Users & Elders (${users.length}/${elders.length})`,
                  Icon: Users,
                },
                {
                  id: "applications",
                  label: `Applications (${applications.length})`,
                  Icon: ClipboardCheck,
                },
                {
                  id: "documents",
                  label: `Documents & Alerts (${documents.length}/${notifications.length})`,
                  Icon: FileText,
                },
                { id: "activity", label: `Activity Feed (${activityFeed.length})`, Icon: Activity },
              ] as const
            ).map(({ id, label, Icon }) => (
              <Button
                key={id}
                type="button"
                role="tab"
                aria-selected={activeTab === id}
                size="sm"
                variant={activeTab === id ? "default" : "outline"}
                onClick={() => setActiveTab(id)}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{label}</span>
              </Button>
            ))}
          </div>
        </NouveauCard>
      )}

      {(!isDemo || activeTab === "schemes") && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <FloralFrame>
              <h2 className="mb-4 text-xl font-bold text-[#1c2526]">Publish Curated Scheme</h2>
              <form onSubmit={(e) => void handleCreateScheme(e)} className="space-y-3">
                <div className="space-y-1">
                  <Label htmlFor="adm-slug">Slug (lowercase-hyphen)</Label>
                  <Input
                    id="adm-slug"
                    required
                    value={slug}
                    onChange={(e) => setSlug(e.target.value)}
                    placeholder="mh-senior-aid-2026"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="adm-title">Official Scheme Title</Label>
                  <Input
                    id="adm-title"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="adm-auth">Department / Authority</Label>
                    <Input
                      id="adm-auth"
                      required
                      value={authority}
                      onChange={(e) => setAuthority(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="adm-level">Level &amp; State</Label>
                    <div className="flex gap-2">
                      <Select
                        id="adm-level"
                        value={authorityLevel}
                        onChange={(e) => setAuthorityLevel(e.target.value as "STATE" | "CENTRAL")}
                      >
                        <option value="STATE">STATE</option>
                        <option value="CENTRAL">CENTRAL</option>
                      </Select>
                      <Input
                        aria-label="State code"
                        value={stateCode}
                        onChange={(e) => setStateCode(e.target.value)}
                      />
                    </div>
                  </div>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="adm-url">Official Source URL</Label>
                  <Input
                    id="adm-url"
                    type="url"
                    required
                    value={sourceUrl}
                    onChange={(e) => setSourceUrl(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="adm-desc">Description</Label>
                  <Textarea
                    id="adm-desc"
                    required
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="adm-ben">Benefits Summary</Label>
                  <Textarea
                    id="adm-ben"
                    required
                    value={benefitsSummary}
                    onChange={(e) => setBenefitsSummary(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="adm-proc">Application Process</Label>
                  <Textarea
                    id="adm-proc"
                    required
                    value={applicationProcess}
                    onChange={(e) => setApplicationProcess(e.target.value)}
                  />
                </div>
                <NouveauButton type="submit" disabled={busy}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Create scheme</span>
                </NouveauButton>
              </form>
            </FloralFrame>
          </div>

          <div className="space-y-6 lg:col-span-7">
            <NouveauCard className="space-y-3 p-5">
              <h2 className="text-xl font-bold text-[#1c2526]">
                Scheme Catalog ({schemes.length})
              </h2>
              <ul className="space-y-2">
                {schemes.map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#d6ceb0] bg-[#fffff9] p-3 text-sm"
                  >
                    <div>
                      <p className="font-bold text-[#1c2526]">{item.title}</p>
                      <p className="font-mono text-xs text-[#495858]">
                        {item.slug} · {item.sourceType}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={item.isActive ? "success" : "outline"}>
                        {item.isActive ? "Active" : "Inactive"}
                      </Badge>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => void handleToggleActive(item)}
                      >
                        {item.isActive ? "Deactivate" : "Activate"}
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            </NouveauCard>

            <NouveauCard className="space-y-3 p-5">
              <h2 className="text-xl font-bold text-[#1c2526]">
                Recent Non-PHI Audit Log ({auditLogs.length})
              </h2>
              <ul className="max-h-72 space-y-1.5 overflow-auto font-mono text-xs text-[#495858]">
                {auditLogs.map((log) => (
                  <li key={log.id} className="rounded-lg border border-[#d6ceb0] bg-[#fffff0] p-2">
                    {new Date(log.createdAt).toLocaleString()} · <strong>{log.action}</strong> (
                    {log.resourceType})
                  </li>
                ))}
              </ul>
            </NouveauCard>
          </div>
        </div>
      )}

      {isDemo && activeTab === "users" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <NouveauCard className="space-y-3 p-5">
            <h2 className="text-xl font-bold text-[#1c2526]">
              Synthetic Users &amp; Roles ({users.length})
            </h2>
            <ul className="space-y-2">
              {users.map((u) => (
                <li
                  key={u.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#d6ceb0] bg-[#fffff0] p-3 text-sm"
                >
                  <div>
                    <p className="font-bold text-[#1c2526]">{u.fullName}</p>
                    <p className="font-mono text-xs text-[#495858]">
                      {u.email} · {u.preferredLanguage.toUpperCase()}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {u.roles.map((r) => (
                      <Badge key={r} variant="outline">
                        {r}
                      </Badge>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          </NouveauCard>

          <NouveauCard className="space-y-3 p-5">
            <h2 className="text-xl font-bold text-[#1c2526]">Elder Profiles ({elders.length})</h2>
            <ul className="space-y-2">
              {elders.map((el) => (
                <li
                  key={el.id}
                  className="rounded-xl border border-[#d6ceb0] bg-[#fffff0] p-3 text-sm"
                >
                  <p className="font-bold text-[#1c2526]">{el.fullName}</p>
                  <p className="text-xs text-[#495858]">
                    DOB: {el.dateOfBirth ?? "N/A"} · Language: {el.preferredLanguage.toUpperCase()}
                  </p>
                  {el.address && <p className="mt-1 text-xs text-[#495858]">{el.address}</p>}
                </li>
              ))}
            </ul>
          </NouveauCard>
        </div>
      )}

      {isDemo && activeTab === "applications" && (
        <NouveauCard className="space-y-3 p-5">
          <h2 className="text-xl font-bold text-[#1c2526]">
            Demo Benefit Applications Review ({applications.length})
          </h2>
          <ul className="space-y-3">
            {applications.map((app) => (
              <li
                key={app.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#d6ceb0] bg-[#fffff0] p-4 text-sm"
              >
                <div className="space-y-1">
                  <p className="font-bold text-[#1c2526]">{app.schemeTitle ?? app.schemeId}</p>
                  <p className="font-mono text-xs text-[#495858]">
                    Elder: {String(app.applicantSnapshot?.elderName ?? app.elderId)} · Ref:{" "}
                    {app.externalReferenceNumber ?? "Not assigned"}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={app.status === "APPROVED" ? "success" : "info"}>
                    {app.status}
                  </Badge>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => void handleReviewApplication(app.id, "UNDER_REVIEW")}
                  >
                    Mark Under Review
                  </Button>
                  <Button
                    size="sm"
                    disabled={busy}
                    onClick={() => void handleReviewApplication(app.id, "APPROVED")}
                  >
                    Simulate Approve
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </NouveauCard>
      )}

      {isDemo && activeTab === "documents" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <NouveauCard className="space-y-3 p-5">
            <h2 className="text-xl font-bold text-[#1c2526]">
              Synthetic Documents Overview ({documents.length})
            </h2>
            <ul className="space-y-2">
              {documents.map((doc) => (
                <li
                  key={doc.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#d6ceb0] bg-[#fffff0] p-3 text-sm"
                >
                  <div>
                    <p className="font-bold text-[#1c2526]">{doc.title}</p>
                    <p className="font-mono text-xs text-[#495858]">
                      {doc.category} · {doc.ocrStatus}
                    </p>
                  </div>
                  <Badge variant={doc.isVerifiedByUser ? "success" : "outline"}>
                    {doc.isVerifiedByUser ? "Reviewed" : "Draft"}
                  </Badge>
                </li>
              ))}
            </ul>
          </NouveauCard>

          <NouveauCard className="space-y-3 p-5">
            <div className="flex items-center gap-2">
              <Bell className="h-5 w-5 text-[#008080]" aria-hidden="true" />
              <h2 className="text-xl font-bold text-[#1c2526]">
                Notifications Dispatched ({notifications.length})
              </h2>
            </div>
            <ul className="space-y-2">
              {notifications.map((n) => (
                <li
                  key={n.id}
                  className="rounded-xl border border-[#d6ceb0] bg-[#fffff0] p-3 text-sm"
                >
                  <p className="font-bold text-[#1c2526]">{n.title}</p>
                  <p className="text-xs text-[#495858]">{n.body}</p>
                </li>
              ))}
            </ul>
          </NouveauCard>
        </div>
      )}

      {isDemo && activeTab === "activity" && (
        <NouveauCard className="space-y-3 p-5">
          <h2 className="text-xl font-bold text-[#1c2526]">
            Simulated Platform Activity Logs ({activityFeed.length})
          </h2>
          <ul className="space-y-2 text-sm">
            {activityFeed.map((item) => (
              <li key={item.id} className="rounded-xl border border-[#d6ceb0] bg-[#fffff0] p-3">
                <p className="font-semibold text-[#1c2526]">{item.summary}</p>
                <p className="font-mono text-xs text-[#495858]">
                  {item.actorName} · {item.action} · {new Date(item.createdAt).toLocaleString()}
                </p>
              </li>
            ))}
          </ul>
        </NouveauCard>
      )}
    </div>
  );
}
