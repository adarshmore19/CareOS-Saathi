import type {
  EligibilityEvaluation,
  EligibilityResultStatus,
  EvaluatedRuleExplanation,
} from "@careos-saathi/shared-types";
import { demoNowIso, nextDemoId } from "@/demo/data/seed-helpers";
import {
  appendDemoAudit,
  DemoHttpError,
  requireDemoUser,
  requireElderAccess,
} from "@/demo/services/access";
import { loadDemoDatabase, updateDemoDatabase } from "@/demo/storage/demo-storage";

interface SchemeRuleDef {
  rule_id: string;
  field: string;
  operator: "gte" | "lte" | "eq" | "in" | "not_in";
  value: unknown;
  mandatory?: boolean;
  label?: string;
  source?: string;
}

function evaluateSingleRule(
  rule: SchemeRuleDef,
  input: Record<string, unknown>
): EvaluatedRuleExplanation {
  const actual = input[rule.field];
  const label = rule.label ?? rule.field;
  const source = rule.source ?? "Scheme Eligibility Rule";
  const mandatory = rule.mandatory !== false;

  if (actual === undefined || actual === null || actual === "") {
    return {
      rule_id: rule.rule_id,
      field: rule.field,
      label,
      source,
      mandatory,
      outcome: "MISSING_INPUT",
      explanation: `No value provided for '${rule.field}'.`,
    };
  }

  let matched = false;
  switch (rule.operator) {
    case "gte":
      matched = Number(actual) >= Number(rule.value);
      break;
    case "lte":
      matched = Number(actual) <= Number(rule.value);
      break;
    case "eq":
      matched = String(actual).toUpperCase() === String(rule.value).toUpperCase();
      break;
    case "in":
      matched = Array.isArray(rule.value) && rule.value.includes(actual);
      break;
    case "not_in":
      matched = Array.isArray(rule.value) && !rule.value.includes(actual);
      break;
  }

  return {
    rule_id: rule.rule_id,
    field: rule.field,
    label,
    source,
    mandatory,
    outcome: matched ? "MATCHED" : "UNMET",
    explanation: matched
      ? `Input (${String(actual)}) satisfies '${label}'.`
      : `Input (${String(actual)}) does not satisfy '${label}'.`,
  };
}

export const demoEligibilityService = {
  evaluate(
    elderId: string,
    schemeId: string,
    input: Record<string, unknown>
  ): EligibilityEvaluation {
    return updateDemoDatabase((db) => {
      const user = requireDemoUser(db);
      requireElderAccess(db, user, elderId, "VIEW_PROFILE");
      const scheme = db.schemes.find((s) => s.id === schemeId);
      if (!scheme) throw new DemoHttpError(404, "NOT_FOUND", "Scheme not found.");

      const contradictions: string[] = [];
      if (
        input.bplStatus === true &&
        typeof input.annualIncomeInr === "number" &&
        input.annualIncomeInr > 300000
      ) {
        contradictions.push(
          "Reported BPL status=true conflicts with annual income above INR 3,00,000; official Tehsil verification is required."
        );
      }

      const evaluated = (scheme.eligibilityRules as unknown as SchemeRuleDef[]).map((r) =>
        evaluateSingleRule(r, input)
      );

      const matchedRules = evaluated.filter((r) => r.outcome === "MATCHED");
      const unmetRules = evaluated.filter((r) => r.outcome === "UNMET");
      const missingInputs = evaluated
        .filter((r) => r.outcome === "MISSING_INPUT")
        .map((r) => r.field);

      const elderDocs = db.documents
        .filter((d) => d.elderId === elderId && !d.isArchived)
        .map((d) => d.category);
      const declaredDocs = Array.isArray(input.availableDocumentCategories)
        ? (input.availableDocumentCategories as string[])
        : [];
      const availableDocs = new Set([...elderDocs, ...declaredDocs]);
      const missingDocuments = scheme.requiredDocumentCategories.filter(
        (cat) => !availableDocs.has(cat)
      );

      let resultStatus: EligibilityResultStatus = "ELIGIBLE";
      if (unmetRules.some((r) => r.mandatory)) {
        resultStatus = "INELIGIBLE";
      } else if (
        contradictions.length > 0 ||
        missingInputs.length > 0 ||
        missingDocuments.length > 0
      ) {
        resultStatus =
          matchedRules.length === 0 && missingInputs.length > 0
            ? "INSUFFICIENT_INFO"
            : "POTENTIALLY_ELIGIBLE";
      }

      const now = demoNowIso();
      const record: EligibilityEvaluation = {
        id: nextDemoId("eval"),
        elderId,
        schemeId: scheme.id,
        schemeTitle: scheme.title,
        evaluatedByUserId: user.id,
        ruleVersion: scheme.ruleVersion,
        resultStatus,
        inputSnapshot: input,
        matchedRules,
        unmetRules,
        missingInputs,
        missingDocuments,
        contradictions,
        ruleSources: Array.from(new Set(evaluated.map((e) => e.source))),
        disclaimer:
          "DEMO SIMULATION ONLY — This deterministic eligibility evaluation runs locally on synthetic data. Only government authorities issue official eligibility decisions.",
        evaluatedAt: now,
        createdAt: now,
      };

      db.eligibilityEvaluations.unshift(record);
      appendDemoAudit(
        db,
        user,
        "ELIGIBILITY_EVALUATED",
        "eligibility_evaluation",
        record.id,
        `Simulated eligibility (${record.resultStatus}) for ${scheme.title}`
      );
      return record;
    });
  },

  listEvaluations(elderId: string, schemeId?: string): EligibilityEvaluation[] {
    const db = loadDemoDatabase();
    const user = requireDemoUser(db);
    requireElderAccess(db, user, elderId, "VIEW_PROFILE");
    return db.eligibilityEvaluations.filter(
      (ev) => ev.elderId === elderId && (!schemeId || ev.schemeId === schemeId)
    );
  },
};
