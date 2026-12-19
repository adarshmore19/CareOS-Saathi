import type {
  BenefitApplication,
  EligibilityEvaluation,
  SavedScheme,
} from "@careos-saathi/shared-types";
import { DEMO_ELDER_USER_ID, DEMO_FAMILY_USER_ID } from "@/demo/auth/demo-users";
import { DEMO_ELDER_SAVITA_ID } from "@/demo/data/elders";
import { createSeedSchemes } from "@/demo/data/schemes";
import { isoDateTimeOffset } from "@/demo/data/seed-helpers";

export function createSeedApplications(seededAt: string): {
  savedSchemesByUser: Record<string, SavedScheme[]>;
  eligibilityEvaluations: EligibilityEvaluation[];
  applications: BenefitApplication[];
} {
  const schemes = createSeedSchemes(seededAt);
  const shravanbal = schemes[0]!;
  const pmjay = schemes[2]!;

  const savedSchemesByUser: Record<string, SavedScheme[]> = {
    [DEMO_ELDER_USER_ID]: [
      {
        id: "saved-demo-elder-1",
        userId: DEMO_ELDER_USER_ID,
        elderId: DEMO_ELDER_SAVITA_ID,
        scheme: shravanbal,
        notes: "Income certificate ready; renew soon.",
        createdAt: seededAt,
      },
      {
        id: "saved-demo-elder-2",
        userId: DEMO_ELDER_USER_ID,
        elderId: DEMO_ELDER_SAVITA_ID,
        scheme: pmjay,
        notes: "Eligible under 70+ expansion.",
        createdAt: seededAt,
      },
    ],
    [DEMO_FAMILY_USER_ID]: [
      {
        id: "saved-demo-family-1",
        userId: DEMO_FAMILY_USER_ID,
        elderId: DEMO_ELDER_SAVITA_ID,
        scheme: shravanbal,
        notes: "Tracking for Savita Aai.",
        createdAt: seededAt,
      },
    ],
  };

  const eligibilityEvaluations: EligibilityEvaluation[] = [
    {
      id: "eval-demo-shravanbal-savita",
      elderId: DEMO_ELDER_SAVITA_ID,
      schemeId: shravanbal.id,
      schemeTitle: shravanbal.title,
      evaluatedByUserId: DEMO_FAMILY_USER_ID,
      ruleVersion: shravanbal.ruleVersion,
      resultStatus: "ELIGIBLE",
      inputSnapshot: {
        age: 72,
        stateCode: "MH",
        annualIncomeInr: 84000,
        hasOtherPension: false,
      },
      matchedRules: [
        {
          rule_id: "shravan-age",
          field: "age",
          label: "Applicant age must be 65 years or above",
          source: "Maharashtra SJSA Shravanbal GR",
          mandatory: true,
          outcome: "MATCHED",
          explanation: "Provided age 72 satisfies >= 65.",
        },
        {
          rule_id: "shravan-state",
          field: "stateCode",
          label: "Resident / domiciled in Maharashtra (MH)",
          source: "Maharashtra SJSA Eligibility Guidelines",
          mandatory: true,
          outcome: "MATCHED",
          explanation: "Provided state MH matches MH.",
        },
        {
          rule_id: "shravan-income",
          field: "annualIncomeInr",
          label: "Annual family income within prescribed threshold",
          source: "SJSA Income Threshold Notice",
          mandatory: true,
          outcome: "MATCHED",
          explanation: "Provided INR 84,000 is within <= INR 1,00,000.",
        },
      ],
      unmetRules: [],
      missingInputs: [],
      missingDocuments: [],
      contradictions: [],
      ruleSources: ["Maharashtra SJSA Shravanbal GR", "SJSA Income Threshold Notice"],
      disclaimer:
        "DEMO SIMULATION ONLY — This rule-based assessment runs locally in Demo Mode on synthetic data. Official eligibility decisions are made solely by government authorities.",
      evaluatedAt: seededAt,
      createdAt: seededAt,
    },
  ];

  const applications: BenefitApplication[] = [
    {
      id: "app-demo-shravanbal",
      elderId: DEMO_ELDER_SAVITA_ID,
      schemeId: shravanbal.id,
      schemeTitle: shravanbal.title,
      eligibilityEvaluationId: "eval-demo-shravanbal-savita",
      createdByUserId: DEMO_FAMILY_USER_ID,
      status: "UNDER_REVIEW",
      applicantSnapshot: {
        elderName: "Savita Kulkarni",
        age: 72,
        annualIncomeInr: 84000,
        district: "Pune",
      },
      submissionMode: "GUIDED_MANUAL",
      officialPortalUrl: shravanbal.officialSourceUrl,
      manualSubmissionNotice:
        "DEMO RECORD — Assisted application tracking entry. No government portal submission was performed.",
      externalReferenceNumber: "MH-PUNE-DEMO-2026-1094",
      submittedAt: isoDateTimeOffset(-4, 14, 0),
      lastStatusChangedAt: isoDateTimeOffset(-2, 11, 30),
      nextFollowupAt: isoDateTimeOffset(5, 11, 0),
      attachedDocuments: [
        {
          id: "appdoc-demo-1",
          applicationId: "app-demo-shravanbal",
          documentId: "doc-demo-savita-aadhaar",
          elderId: DEMO_ELDER_SAVITA_ID,
          requiredCategory: "AADHAAR",
          attachedByUserId: DEMO_FAMILY_USER_ID,
          notes: "Synthetic Aadhaar attached",
          documentTitle: "Aadhaar Card (Synthetic Sample)",
          documentCategory: "AADHAAR",
          createdAt: seededAt,
        },
        {
          id: "appdoc-demo-2",
          applicationId: "app-demo-shravanbal",
          documentId: "doc-demo-savita-income",
          elderId: DEMO_ELDER_SAVITA_ID,
          requiredCategory: "INCOME_CERTIFICATE",
          attachedByUserId: DEMO_FAMILY_USER_ID,
          notes: "INR 84,000 income certificate",
          documentTitle: "Annual Income Certificate — MH",
          documentCategory: "INCOME_CERTIFICATE",
          createdAt: seededAt,
        },
      ],
      history: [
        {
          id: "apphist-demo-1",
          applicationId: "app-demo-shravanbal",
          elderId: DEMO_ELDER_SAVITA_ID,
          changedByUserId: DEMO_FAMILY_USER_ID,
          fromStatus: null,
          toStatus: "DRAFT",
          notes: "Draft created from Shravanbal eligibility assessment.",
          createdAt: isoDateTimeOffset(-5, 10, 0),
        },
        {
          id: "apphist-demo-2",
          applicationId: "app-demo-shravanbal",
          elderId: DEMO_ELDER_SAVITA_ID,
          changedByUserId: DEMO_FAMILY_USER_ID,
          fromStatus: "DRAFT",
          toStatus: "SUBMITTED",
          notes: "Recorded external Setu submission reference MH-PUNE-DEMO-2026-1094.",
          createdAt: isoDateTimeOffset(-4, 14, 0),
        },
        {
          id: "apphist-demo-3",
          applicationId: "app-demo-shravanbal",
          elderId: DEMO_ELDER_SAVITA_ID,
          changedByUserId: DEMO_FAMILY_USER_ID,
          fromStatus: "SUBMITTED",
          toStatus: "UNDER_REVIEW",
          notes: "Tehsil scrutiny scheduled.",
          createdAt: isoDateTimeOffset(-2, 11, 30),
        },
      ],
      createdAt: isoDateTimeOffset(-5, 10, 0),
      updatedAt: isoDateTimeOffset(-2, 11, 30),
    },
    {
      id: "app-demo-pmjay-draft",
      elderId: DEMO_ELDER_SAVITA_ID,
      schemeId: pmjay.id,
      schemeTitle: pmjay.title,
      eligibilityEvaluationId: null,
      createdByUserId: DEMO_ELDER_USER_ID,
      status: "DRAFT",
      applicantSnapshot: {
        elderName: "Savita Kulkarni",
        preferredLanguage: "mr",
      },
      submissionMode: "OFFICIAL_PORTAL_REDIRECT",
      officialPortalUrl: pmjay.officialSourceUrl,
      manualSubmissionNotice: "DEMO RECORD — Assisted draft for Ayushman Vaya Vandana 70+ card.",
      externalReferenceNumber: null,
      submittedAt: null,
      lastStatusChangedAt: seededAt,
      nextFollowupAt: isoDateTimeOffset(4, 10, 0),
      attachedDocuments: [],
      history: [
        {
          id: "apphist-demo-4",
          applicationId: "app-demo-pmjay-draft",
          elderId: DEMO_ELDER_SAVITA_ID,
          changedByUserId: DEMO_ELDER_USER_ID,
          fromStatus: null,
          toStatus: "DRAFT",
          notes: "Saved draft for Aadhaar e-KYC.",
          createdAt: seededAt,
        },
      ],
      createdAt: seededAt,
      updatedAt: seededAt,
    },
  ];

  return { savedSchemesByUser, eligibilityEvaluations, applications };
}
