import type { ElderDocumentDetail } from "@careos-saathi/shared-types";
import {
  DEMO_ELDER_USER_ID,
  DEMO_FAMILY_USER_ID,
  DEMO_ISOLATED_ELDER_USER_ID,
} from "@/demo/auth/demo-users";
import { DEMO_ELDER_MOHAN_ID, DEMO_ELDER_SAVITA_ID } from "@/demo/data/elders";
import { isoDateOffset } from "@/demo/data/seed-helpers";
import type { DemoDocumentBinary } from "@/demo/types/demo-types";

export function buildSyntheticPreviewSvg(title: string, subtitle: string, lines: string[]): string {
  const safe = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const lineNodes = lines
    .slice(0, 5)
    .map(
      (line, idx) =>
        `<text x="48" y="${150 + idx * 32}" font-family="monospace" font-size="15" fill="#1c2526">${safe(line)}</text>`
    )
    .join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="680" height="360" viewBox="0 0 680 360">
  <rect width="680" height="360" rx="16" fill="#fffff0" stroke="#cfb53b" stroke-width="3"/>
  <rect x="18" y="18" width="644" height="324" rx="12" fill="#fffdd0" stroke="#008080" stroke-width="1.5"/>
  <text x="48" y="64" font-family="serif" font-size="24" font-weight="bold" fill="#008080">${safe(title)}</text>
  <text x="48" y="96" font-family="sans-serif" font-size="14" fill="#800020">${safe(subtitle)} (Synthetic Demo Preview)</text>
  <line x1="48" y1="114" x2="620" y2="114" stroke="#d6ceb0" stroke-width="1.5"/>
  ${lineNodes}
  <text x="48" y="320" font-family="sans-serif" font-size="12" fill="#495858">CareOS Saathi Demo Vault — Synthetic Sample Only</text>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function createSeedDocuments(seededAt: string): {
  documents: ElderDocumentDetail[];
  documentContentById: Record<string, DemoDocumentBinary>;
} {
  const aadhaarSvg = buildSyntheticPreviewSvg(
    "Synthetic Identity Sample — Aadhaar Card",
    "Demo Holder: Savita Kulkarni",
    [
      "Name: Savita Vasant Kulkarni",
      "Year of Birth: 1954 | Gender: Female",
      "Demo Ref (Masked): XXXX-XXXX-4821",
      "Address: Kothrud, Pune, Maharashtra 411038",
      "Note: Sample only — not an official UIDAI artifact",
    ]
  );

  const incomeSvg = buildSyntheticPreviewSvg(
    "Synthetic Income Certificate Sample",
    "Tehsildar Office Pune — Demo Record",
    [
      "Applicant: Savita Vasant Kulkarni",
      "Annual Household Income: INR 84,000",
      "District: Pune, Maharashtra",
      `Valid Until: ${isoDateOffset(22)}`,
      "Status: Simulated Demo Verification",
    ]
  );

  const rxSvg = buildSyntheticPreviewSvg(
    "Synthetic Outpatient Prescription",
    "Dr. Arvind Joshi — Ruby Hall Clinic (Demo)",
    [
      "Patient: Savita Kulkarni (Age 72)",
      "1) Amlodipine 5 mg — Once daily after breakfast",
      "2) Metformin SR 500 mg — Once daily after dinner",
      "3) Vitamin D3 1000 IU — Afternoon",
      "Review after 90 days with fasting lipid panel",
    ]
  );

  const bankSvg = buildSyntheticPreviewSvg(
    "Synthetic Senior Citizen Bank Mandate",
    "Bank of Maharashtra — Kothrud Branch (Demo)",
    [
      "Account Holder: Savita V. Kulkarni",
      "A/c No (Masked): XXXXXX9034",
      "IFSC: MAHB0000142",
      "NPCI Direct Benefit Link: Simulated Ready",
    ]
  );

  const documents: ElderDocumentDetail[] = [
    {
      id: "doc-demo-savita-aadhaar",
      elderId: DEMO_ELDER_SAVITA_ID,
      uploadedByUserId: DEMO_ELDER_USER_ID,
      title: "Aadhaar Card (Synthetic Sample)",
      category: "AADHAAR",
      description: "Masked synthetic demo identity card used for welfare scheme eligibility.",
      fileName: "savita-aadhaar-demo.svg",
      mimeType: "image/svg+xml",
      fileSizeBytes: 18420,
      storageBucket: "demo-local-vault",
      issueDate: "2020-04-10",
      expiryDate: null,
      ocrStatus: "COMPLETED",
      ocrProvider: "demo-simulated-ocr",
      ocrRawText:
        "DEMO SIMULATED OCR TEXT: Holder Savita Vasant Kulkarni | Birth Year 1954 | Female | Kothrud, Pune, Maharashtra 411038 | Ref XXXX-XXXX-4821.",
      ocrExtractedFields: {
        holderName: "Savita Vasant Kulkarni",
        referenceHint: "XXXX-XXXX-4821",
        stateCode: "MH",
      },
      verifiedFields: {
        holderName: "Savita Vasant Kulkarni",
        referenceHint: "XXXX-XXXX-4821",
        stateCode: "MH",
        reviewNotes: "Reviewed in demo mode.",
      },
      isVerifiedByUser: true,
      verifiedByUserId: DEMO_ELDER_USER_ID,
      verifiedAt: seededAt,
      ocrError: null,
      isArchived: false,
      isExpiringSoon: false,
      isExpired: false,
      createdAt: seededAt,
      updatedAt: seededAt,
      previewUrl: aadhaarSvg,
      history: [
        {
          id: "dh-demo-1",
          documentId: "doc-demo-savita-aadhaar",
          elderId: DEMO_ELDER_SAVITA_ID,
          actorUserId: DEMO_ELDER_USER_ID,
          eventType: "UPLOADED",
          summary: "Uploaded synthetic Aadhaar sample.",
          createdAt: seededAt,
        },
        {
          id: "dh-demo-2",
          documentId: "doc-demo-savita-aadhaar",
          elderId: DEMO_ELDER_SAVITA_ID,
          actorUserId: DEMO_ELDER_USER_ID,
          eventType: "FIELDS_CORRECTED",
          summary: "Demo holder confirmed extracted fields.",
          createdAt: seededAt,
        },
      ],
    },
    {
      id: "doc-demo-savita-income",
      elderId: DEMO_ELDER_SAVITA_ID,
      uploadedByUserId: DEMO_FAMILY_USER_ID,
      title: "Annual Income Certificate — MH",
      category: "INCOME_CERTIFICATE",
      description: "Expiring within 30 days so families can preview renewal reminders.",
      fileName: "savita-income-certificate-demo.svg",
      mimeType: "image/svg+xml",
      fileSizeBytes: 22110,
      storageBucket: "demo-local-vault",
      issueDate: isoDateOffset(-340),
      expiryDate: isoDateOffset(22),
      ocrStatus: "COMPLETED",
      ocrProvider: "demo-simulated-ocr",
      ocrRawText:
        "DEMO SIMULATED OCR TEXT: Certificate of Annual Income | Name: Savita Kulkarni | Reported Annual Income: INR 84,000 | Pune District, Maharashtra.",
      ocrExtractedFields: {
        holderName: "Savita Vasant Kulkarni",
        incomeAmountInr: 84000,
        referenceHint: "MH-INC-2025-88412",
      },
      verifiedFields: {
        holderName: "Savita Vasant Kulkarni",
        incomeAmountInr: 84000,
        referenceHint: "MH-INC-2025-88412",
      },
      isVerifiedByUser: true,
      verifiedByUserId: DEMO_FAMILY_USER_ID,
      verifiedAt: seededAt,
      ocrError: null,
      isArchived: false,
      isExpiringSoon: true,
      isExpired: false,
      createdAt: seededAt,
      updatedAt: seededAt,
      previewUrl: incomeSvg,
      history: [
        {
          id: "dh-demo-3",
          documentId: "doc-demo-savita-income",
          elderId: DEMO_ELDER_SAVITA_ID,
          actorUserId: DEMO_FAMILY_USER_ID,
          eventType: "UPLOADED",
          summary: "Uploaded by Rahul Kulkarni (Family Guardian).",
          createdAt: seededAt,
        },
      ],
    },
    {
      id: "doc-demo-savita-prescription",
      elderId: DEMO_ELDER_SAVITA_ID,
      uploadedByUserId: DEMO_FAMILY_USER_ID,
      title: "Cardiology Outpatient Prescription",
      category: "MEDICAL_PRESCRIPTION",
      description: "Routine outpatient medicine list from Dr. Arvind Joshi.",
      fileName: "cardiology-rx-demo.svg",
      mimeType: "image/svg+xml",
      fileSizeBytes: 19300,
      storageBucket: "demo-local-vault",
      issueDate: isoDateOffset(-30),
      expiryDate: isoDateOffset(150),
      ocrStatus: "COMPLETED",
      ocrProvider: "demo-simulated-ocr",
      ocrRawText:
        "DEMO SIMULATED OCR TEXT: Amlodipine 5 mg OD, Metformin SR 500 mg OD, Vitamin D3 1000 IU.",
      ocrExtractedFields: {
        holderName: "Savita Kulkarni",
        referenceHint: "RX-RUBY-4109",
      },
      verifiedFields: {},
      isVerifiedByUser: false,
      verifiedByUserId: null,
      verifiedAt: null,
      ocrError: null,
      isArchived: false,
      isExpiringSoon: false,
      isExpired: false,
      createdAt: seededAt,
      updatedAt: seededAt,
      previewUrl: rxSvg,
      history: [
        {
          id: "dh-demo-4",
          documentId: "doc-demo-savita-prescription",
          elderId: DEMO_ELDER_SAVITA_ID,
          actorUserId: DEMO_FAMILY_USER_ID,
          eventType: "OCR_PROCESSED",
          summary: "Simulated OCR summary generated.",
          createdAt: seededAt,
        },
      ],
    },
    {
      id: "doc-demo-savita-bank",
      elderId: DEMO_ELDER_SAVITA_ID,
      uploadedByUserId: DEMO_ELDER_USER_ID,
      title: "Bank of Maharashtra Passbook First Page",
      category: "BANK_DOCUMENT",
      description: "Direct benefit transfer (DBT) mandate copy for pension disbursement.",
      fileName: "bank-mandate-demo.svg",
      mimeType: "image/svg+xml",
      fileSizeBytes: 15800,
      storageBucket: "demo-local-vault",
      issueDate: "2023-01-18",
      expiryDate: null,
      ocrStatus: "COMPLETED",
      ocrProvider: "demo-simulated-ocr",
      ocrRawText:
        "DEMO SIMULATED OCR TEXT: Bank of Maharashtra Kothrud | IFSC MAHB0000142 | Account XXXXXX9034 | Savita Kulkarni.",
      ocrExtractedFields: {
        holderName: "Savita V. Kulkarni",
        referenceHint: "MAHB0000142",
      },
      verifiedFields: {
        holderName: "Savita V. Kulkarni",
        referenceHint: "MAHB0000142",
      },
      isVerifiedByUser: true,
      verifiedByUserId: DEMO_ELDER_USER_ID,
      verifiedAt: seededAt,
      ocrError: null,
      isArchived: false,
      isExpiringSoon: false,
      isExpired: false,
      createdAt: seededAt,
      updatedAt: seededAt,
      previewUrl: bankSvg,
      history: [],
    },
    {
      id: "doc-demo-mohan-isolated",
      elderId: DEMO_ELDER_MOHAN_ID,
      uploadedByUserId: DEMO_ISOLATED_ELDER_USER_ID,
      title: "Mohan Deshmukh Aadhaar (Isolated Record)",
      category: "AADHAAR",
      description: "Belongs strictly to Elder B for cross-elder isolation tests.",
      fileName: "mohan-isolated.svg",
      mimeType: "image/svg+xml",
      fileSizeBytes: 12000,
      storageBucket: "demo-local-vault",
      issueDate: "2021-01-01",
      expiryDate: null,
      ocrStatus: "COMPLETED",
      ocrProvider: "demo-simulated-ocr",
      ocrRawText: "Isolated synthetic elder document.",
      ocrExtractedFields: { holderName: "Mohan Deshmukh" },
      verifiedFields: {},
      isVerifiedByUser: false,
      verifiedByUserId: null,
      verifiedAt: null,
      ocrError: null,
      isArchived: false,
      isExpiringSoon: false,
      isExpired: false,
      createdAt: seededAt,
      updatedAt: seededAt,
      previewUrl: buildSyntheticPreviewSvg("Isolated Elder Document", "Mohan Deshmukh", [
        "Strictly isolated from other elders.",
      ]),
      history: [],
    },
  ];

  const documentContentById: Record<string, DemoDocumentBinary> = {};
  for (const doc of documents) {
    documentContentById[doc.id] = {
      mimeType: doc.mimeType,
      contentText: doc.ocrRawText ?? doc.title,
      dataUrl: doc.previewUrl,
    };
  }

  return { documents, documentContentById };
}
