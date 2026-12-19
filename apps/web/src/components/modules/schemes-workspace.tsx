"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  ExternalLink,
  GitCompare,
  HelpCircle,
  Landmark,
  Search,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import type {
  EligibilityEvaluation,
  GovernmentScheme,
  SchemeCategory,
  SchemeCompareResult,
} from "@careos-saathi/shared-types";
import { ElderSwitcher } from "@/components/care/elder-switcher";
import { NouveauButton, NouveauCard } from "@/components/nouveau";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { useWorkspaceSession } from "@/hooks/use-workspace-session";
import { ApiClientError } from "@/lib/api-client";
import { useLanguage } from "@/lib/i18n/language-context";
import { applicationsService } from "@/services/applications.service";
import { schemesService } from "@/services/schemes.service";

const SCHEME_CATEGORIES: readonly { value: SchemeCategory; label: string }[] = [
  { value: "PENSION", label: "Pension" },
  { value: "HEALTHCARE", label: "Healthcare" },
  { value: "SENIOR_CITIZEN_WELFARE", label: "Senior Citizen Welfare" },
  { value: "FINANCIAL_ASSISTANCE", label: "Financial Assistance" },
  { value: "DISABILITY_SUPPORT", label: "Disability Support" },
  { value: "HOUSING", label: "Housing" },
  { value: "FOOD_SECURITY", label: "Food Security" },
  { value: "STATE_WELFARE", label: "State Welfare" },
  { value: "CENTRAL_WELFARE", label: "Central Welfare" },
];

function evaluationBadge(status: EligibilityEvaluation["resultStatus"]) {
  switch (status) {
    case "ELIGIBLE":
      return { variant: "success" as const, Icon: CheckCircle2, label: "Indicatively Eligible" };
    case "POTENTIALLY_ELIGIBLE":
      return { variant: "warning" as const, Icon: HelpCircle, label: "Potentially Eligible" };
    case "INELIGIBLE":
      return { variant: "destructive" as const, Icon: XCircle, label: "Criteria Not Met" };
    default:
      return { variant: "info" as const, Icon: HelpCircle, label: "Insufficient Information" };
  }
}

export function SchemesWorkspace() {
  const { loading, accessToken, elders, isDemo } = useWorkspaceSession();
  const { language, t } = useLanguage();

  const [selectedElderId, setSelectedElderId] = useState("");
  const [schemes, setSchemes] = useState<GovernmentScheme[]>([]);
  const [selectedScheme, setSelectedScheme] = useState<GovernmentScheme | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareResult, setCompareResult] = useState<SchemeCompareResult | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [authorityFilter, setAuthorityFilter] = useState("");
  const [savedOnly, setSavedOnly] = useState(false);

  const [evalAge, setEvalAge] = useState("");
  const [evalState, setEvalState] = useState("MH");
  const [evalIncome, setEvalIncome] = useState("");
  const [evalBpl, setEvalBpl] = useState<"unknown" | "true" | "false">("unknown");
  const [evalDisability, setEvalDisability] = useState("");
  const [evalOtherPension, setEvalOtherPension] = useState<"unknown" | "true" | "false">("unknown");

  const [evaluation, setEvaluation] = useState<EligibilityEvaluation | null>(null);
  const [pastEvaluations, setPastEvaluations] = useState<EligibilityEvaluation[]>([]);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    const first = elders[0];
    if (!selectedElderId && first) {
      setSelectedElderId(first.id);
    }
  }, [elders, selectedElderId]);

  const loadSchemes = useCallback(async () => {
    if (!accessToken) return;
    setErrorMessage(null);
    try {
      const res = await schemesService.listSchemes(accessToken, {
        q: searchQuery || undefined,
        category: categoryFilter || undefined,
        authorityLevel: authorityFilter || undefined,
      });
      setSchemes(res.data);
      const firstScheme = res.data[0];
      if (firstScheme && !selectedScheme) {
        setSelectedScheme(firstScheme);
      }
    } catch (err) {
      setErrorMessage(err instanceof ApiClientError ? err.message : t.common.unexpectedErrorBody);
    }
  }, [
    accessToken,
    searchQuery,
    categoryFilter,
    authorityFilter,
    selectedScheme,
    t.common.unexpectedErrorBody,
  ]);

  useEffect(() => {
    void loadSchemes();
  }, [loadSchemes]);

  useEffect(() => {
    if (!accessToken || !selectedElderId) return;
    schemesService
      .listEvaluations(selectedElderId, accessToken)
      .then((res) => setPastEvaluations(res.data))
      .catch(() => {});
  }, [accessToken, selectedElderId]);

  function displaySchemeTitle(scheme: GovernmentScheme) {
    if (language === "hi" && scheme.titleHi) return scheme.titleHi;
    if (language === "mr" && scheme.titleMr) return scheme.titleMr;
    return scheme.title;
  }

  async function handleToggleSave(scheme: GovernmentScheme) {
    if (!accessToken) return;
    setErrorMessage(null);
    try {
      if (scheme.isSaved) {
        await schemesService.unsaveScheme(scheme.id, accessToken);
      } else {
        await schemesService.saveScheme(
          scheme.id,
          { elderId: selectedElderId || null },
          accessToken
        );
      }
      await loadSchemes();
    } catch (err) {
      setErrorMessage(err instanceof ApiClientError ? err.message : "Unable to update bookmark.");
    }
  }

  async function handleCompareSelected() {
    if (!accessToken || compareIds.length < 2) return;
    setBusy(true);
    setErrorMessage(null);
    try {
      const res = await schemesService.compareSchemes(compareIds, accessToken);
      setCompareResult(res.data);
    } catch (err) {
      setErrorMessage(err instanceof ApiClientError ? err.message : "Comparison failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRunEligibility(e: React.FormEvent) {
    e.preventDefault();
    if (!accessToken || !selectedElderId || !selectedScheme) {
      setErrorMessage("Select an elder profile and scheme before checking eligibility.");
      return;
    }
    setBusy(true);
    setErrorMessage(null);
    setFeedback(null);
    try {
      const res = await schemesService.evaluateEligibility(
        selectedElderId,
        selectedScheme.id,
        {
          age: evalAge ? Number(evalAge) : null,
          stateCode: evalState.trim() || null,
          annualIncomeInr: evalIncome ? Number(evalIncome) : null,
          bplStatus: evalBpl === "unknown" ? null : evalBpl === "true",
          disabilityPercent: evalDisability ? Number(evalDisability) : null,
          hasOtherPension: evalOtherPension === "unknown" ? null : evalOtherPension === "true",
        },
        accessToken
      );
      setEvaluation(res.data);
      const listRes = await schemesService.listEvaluations(selectedElderId, accessToken);
      setPastEvaluations(listRes.data);
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError ? err.message : "Eligibility evaluation failed."
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleStartDraftApplication() {
    if (!accessToken || !selectedElderId || !selectedScheme) return;
    setBusy(true);
    setErrorMessage(null);
    try {
      await applicationsService.createApplication(
        selectedElderId,
        {
          schemeId: selectedScheme.id,
          eligibilityEvaluationId:
            evaluation?.schemeId === selectedScheme.id ? evaluation.id : null,
          applicantSnapshot: evaluation?.inputSnapshot ?? {},
          notes: "Created from scheme eligibility review.",
        },
        accessToken
      );
      setFeedback("Guided draft application created! Open Applications to attach documents.");
    } catch (err) {
      setErrorMessage(err instanceof ApiClientError ? err.message : "Unable to start application.");
    } finally {
      setBusy(false);
    }
  }

  const visibleSchemes = savedOnly ? schemes.filter((s) => s.isSaved) : schemes;

  if (loading) {
    return <p className="py-8 text-base text-[#495858]">{t.common.loadingWorkspace}</p>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#cfb53b]/60 bg-[#fffdd0] text-[#008080]">
            <Landmark className="h-6 w-6" aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-3xl font-bold text-[#1c2526]">{t.modules.schemesTitle}</h1>
            <p className="text-base text-[#495858]">{t.modules.schemesSubtitle}</p>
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
          {t.demo.eligibilitySimulationNotice}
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
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#008080]/30 bg-[#008080]/5 p-4 text-base text-[#006666]"
        >
          <span>{feedback}</span>
          <Link href="/applications" className="font-bold underline">
            Go to Applications
          </Link>
        </div>
      )}

      <NouveauCard className="space-y-4 p-5">
        <div className="grid gap-3 md:grid-cols-4">
          <div className="relative md:col-span-2">
            <Search
              className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#667373]"
              aria-hidden="true"
            />
            <Input
              aria-label={t.modules.searchSchemesPlaceholder}
              placeholder={t.modules.searchSchemesPlaceholder}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10"
            />
          </div>
          <Select
            aria-label="Filter schemes by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            <option value="">All categories</option>
            {SCHEME_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </Select>
          <Select
            aria-label="Filter by authority level"
            value={authorityFilter}
            onChange={(e) => setAuthorityFilter(e.target.value)}
          >
            <option value="">Central &amp; State</option>
            <option value="STATE">State (Maharashtra)</option>
            <option value="CENTRAL">Central Government</option>
          </Select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
            <input
              type="checkbox"
              checked={savedOnly}
              onChange={(e) => setSavedOnly(e.target.checked)}
              className="h-4 w-4 accent-[#008080]"
            />
            <span>Show saved schemes only</span>
          </label>
          {compareIds.length >= 2 && (
            <Button variant="outline" onClick={() => void handleCompareSelected()} disabled={busy}>
              <GitCompare className="h-4 w-4" aria-hidden="true" />
              <span>
                {t.modules.compareSelected} ({compareIds.length})
              </span>
            </Button>
          )}
        </div>
      </NouveauCard>

      {compareResult && (
        <NouveauCard className="space-y-4 p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-[#1c2526]">Side-by-Side Scheme Comparison</h2>
            <Button variant="ghost" size="sm" onClick={() => setCompareResult(null)}>
              Close
            </Button>
          </div>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {compareResult.schemes.map((item) => (
              <div key={item.id} className="rounded-xl border border-[#d6ceb0] bg-[#fffff9] p-4">
                <p className="font-bold text-[#1c2526]">{displaySchemeTitle(item)}</p>
                <p className="mt-1 text-xs text-[#495858]">{item.authority}</p>
                <p className="mt-2 text-sm text-[#1c2526]">{item.benefitsSummary}</p>
                <p className="mt-2 font-mono text-xs text-[#008080]">
                  Docs: {item.requiredDocumentCategories.join(", ") || "None listed"}
                </p>
              </div>
            ))}
          </div>
        </NouveauCard>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-5">
          {visibleSchemes.length === 0 ? (
            <NouveauCard className="p-6 text-center text-sm text-[#495858]">
              No active government schemes match your filters. Seed the verified schemes catalog via
              CLI or add a scheme in Admin.
            </NouveauCard>
          ) : (
            visibleSchemes.map((scheme) => {
              const selected = selectedScheme?.id === scheme.id;
              const checkedForCompare = compareIds.includes(scheme.id);
              return (
                <NouveauCard
                  key={scheme.id}
                  className={`space-y-3 p-5 ${selected ? "border-[#008080] ring-1 ring-[#008080]" : ""}`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap gap-1.5">
                        <Badge variant="outline">{scheme.authorityLevel}</Badge>
                        <Badge variant="info">{scheme.category}</Badge>
                        {scheme.isVerified ? (
                          <Badge variant="success">
                            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Verified Official</span>
                          </Badge>
                        ) : (
                          <Badge variant="warning">Unverified Entry</Badge>
                        )}
                      </div>
                      <h2 className="text-lg font-bold text-[#1c2526]">
                        {displaySchemeTitle(scheme)}
                      </h2>
                      <p className="text-xs text-[#495858]">{scheme.authority}</p>
                    </div>
                  </div>

                  <p className="text-sm text-[#1c2526]">{scheme.benefitsSummary}</p>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      variant={selected ? "default" : "outline"}
                      onClick={() => {
                        setSelectedScheme(scheme);
                        setEvaluation(null);
                      }}
                    >
                      Inspect &amp; check eligibility
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => void handleToggleSave(scheme)}>
                      {scheme.isSaved ? (
                        <BookmarkCheck className="h-4 w-4 text-[#008080]" aria-hidden="true" />
                      ) : (
                        <Bookmark className="h-4 w-4" aria-hidden="true" />
                      )}
                      <span>{scheme.isSaved ? t.modules.savedScheme : t.modules.saveScheme}</span>
                    </Button>
                    <label className="flex min-h-11 items-center gap-1.5 text-xs text-[#495858]">
                      <input
                        type="checkbox"
                        checked={checkedForCompare}
                        onChange={(e) => {
                          setCompareIds((prev) =>
                            e.target.checked
                              ? [...prev.slice(-3), scheme.id]
                              : prev.filter((id) => id !== scheme.id)
                          );
                        }}
                        className="h-4 w-4 accent-[#008080]"
                      />
                      <span>Compare</span>
                    </label>
                  </div>
                </NouveauCard>
              );
            })
          )}
        </div>

        <div className="space-y-6 lg:col-span-7">
          {!selectedScheme ? (
            <NouveauCard className="p-8 text-center text-sm text-[#495858]">
              Select a scheme from the list to review official guidelines and run an explainable
              eligibility check.
            </NouveauCard>
          ) : (
            <NouveauCard className="space-y-6 p-6">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge variant="outline">Rule v{selectedScheme.ruleVersion}</Badge>
                  <a
                    href={selectedScheme.officialSourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-[#008080] underline"
                  >
                    <span>Official source portal</span>
                    <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  </a>
                </div>
                <h2 className="text-2xl font-bold text-[#1c2526]">
                  {displaySchemeTitle(selectedScheme)}
                </h2>
                <p className="text-sm text-[#495858]">{selectedScheme.description}</p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-[#d6ceb0] bg-[#fffff9] p-4">
                  <p className="text-xs font-bold uppercase text-[#008080]">Benefits</p>
                  <p className="mt-1 text-sm text-[#1c2526]">{selectedScheme.benefitsSummary}</p>
                </div>
                <div className="rounded-xl border border-[#d6ceb0] bg-[#fffff9] p-4">
                  <p className="text-xs font-bold uppercase text-[#008080]">Required documents</p>
                  <p className="mt-1 font-mono text-xs text-[#1c2526]">
                    {selectedScheme.requiredDocumentCategories.join(", ") || "See official portal"}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-[#d6ceb0] bg-[#fffff9] p-4">
                <p className="text-xs font-bold uppercase text-[#008080]">Application process</p>
                <p className="mt-1 text-sm text-[#1c2526]">{selectedScheme.applicationProcess}</p>
              </div>

              <form
                onSubmit={(e) => void handleRunEligibility(e)}
                className="space-y-4 rounded-xl border border-[#cfb53b]/70 bg-[#fffdd0]/40 p-5"
              >
                <h3 className="text-lg font-bold text-[#1c2526]">{t.modules.checkEligibility}</h3>
                <p className="text-xs text-[#495858]">{t.modules.eligibilityDisclaimer}</p>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1">
                    <Label htmlFor="elig-age">Age (optional if DOB set)</Label>
                    <Input
                      id="elig-age"
                      type="number"
                      min={0}
                      max={125}
                      value={evalAge}
                      onChange={(e) => setEvalAge(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="elig-state">State code</Label>
                    <Input
                      id="elig-state"
                      value={evalState}
                      onChange={(e) => setEvalState(e.target.value)}
                      placeholder="MH"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="elig-income">Annual income (INR)</Label>
                    <Input
                      id="elig-income"
                      type="number"
                      min={0}
                      value={evalIncome}
                      onChange={(e) => setEvalIncome(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="elig-bpl">BPL category</Label>
                    <Select
                      id="elig-bpl"
                      value={evalBpl}
                      onChange={(e) => setEvalBpl(e.target.value as "unknown" | "true" | "false")}
                    >
                      <option value="unknown">Not specified</option>
                      <option value="true">Yes (BPL)</option>
                      <option value="false">No</option>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="elig-dis">Disability (%)</Label>
                    <Input
                      id="elig-dis"
                      type="number"
                      min={0}
                      max={100}
                      value={evalDisability}
                      onChange={(e) => setEvalDisability(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="elig-other">Receiving another pension?</Label>
                    <Select
                      id="elig-other"
                      value={evalOtherPension}
                      onChange={(e) =>
                        setEvalOtherPension(e.target.value as "unknown" | "true" | "false")
                      }
                    >
                      <option value="unknown">Not specified</option>
                      <option value="false">No</option>
                      <option value="true">Yes</option>
                    </Select>
                  </div>
                </div>

                <div className="flex flex-wrap gap-3">
                  <NouveauButton type="submit" disabled={busy || !selectedElderId}>
                    {t.modules.checkEligibility}
                  </NouveauButton>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy || !selectedElderId}
                    onClick={() => void handleStartDraftApplication()}
                  >
                    {t.modules.createApplication}
                  </Button>
                </div>
              </form>

              {evaluation && (
                <div className="space-y-4 rounded-xl border border-[#008080]/40 bg-[#fffff9] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge variant={evaluationBadge(evaluation.resultStatus).variant}>
                      {evaluationBadge(evaluation.resultStatus).label}
                    </Badge>
                    <span className="font-mono text-xs text-[#495858]">
                      v{evaluation.ruleVersion} ·{" "}
                      {new Date(evaluation.evaluatedAt).toLocaleString()}
                    </span>
                  </div>

                  {evaluation.contradictions.length > 0 && (
                    <div className="rounded-lg border border-[#800020]/30 bg-[#800020]/5 p-3 text-sm text-[#800020]">
                      <strong>Contradictions detected:</strong>{" "}
                      {evaluation.contradictions.join(" ")}
                    </div>
                  )}

                  {evaluation.matchedRules.length > 0 && (
                    <div>
                      <p className="text-sm font-bold text-[#1c2526]">Matched criteria</p>
                      <ul className="mt-1 space-y-1 text-sm text-[#1c2526]">
                        {evaluation.matchedRules.map((rule) => (
                          <li key={rule.rule_id}>
                            ✓ {rule.label} — <span className="text-[#495858]">{rule.source}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {evaluation.unmetRules.length > 0 && (
                    <div>
                      <p className="text-sm font-bold text-[#800020]">Unmet or missing criteria</p>
                      <ul className="mt-1 space-y-1 text-sm text-[#1c2526]">
                        {evaluation.unmetRules.map((rule) => (
                          <li key={rule.rule_id}>
                            • {rule.explanation}{" "}
                            <span className="text-xs text-[#495858]">({rule.source})</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {evaluation.missingDocuments.length > 0 && (
                    <p className="text-sm text-[#800020]">
                      <strong>Missing vault documents:</strong>{" "}
                      <span className="font-mono text-xs">
                        {evaluation.missingDocuments.join(", ")}
                      </span>
                    </p>
                  )}

                  <p className="text-xs text-[#495858]">{evaluation.disclaimer}</p>
                </div>
              )}

              {pastEvaluations.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-base font-bold text-[#1c2526]">
                    Recent Elder Eligibility History
                  </h3>
                  <ul className="space-y-2">
                    {pastEvaluations.slice(0, 4).map((item) => (
                      <li
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#d6ceb0] bg-[#fffff0] px-3 py-2 text-sm"
                      >
                        <span>
                          <strong>{item.schemeTitle}</strong> —{" "}
                          <span className="font-mono text-xs">{item.resultStatus}</span>
                        </span>
                        <span className="font-mono text-xs text-[#495858]">
                          {new Date(item.evaluatedAt).toLocaleDateString()}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </NouveauCard>
          )}
        </div>
      </div>
    </div>
  );
}
