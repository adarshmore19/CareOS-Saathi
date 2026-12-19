import type {
  CaretakerAssignment,
  ConsentRecord,
  ElderProfile,
  FamilyMembership,
  InvitationSummary,
} from "@careos-saathi/shared-types";
import {
  DEMO_CARETAKER_USER_ID,
  DEMO_ELDER_USER_ID,
  DEMO_FAMILY_USER_ID,
  DEMO_ISOLATED_ELDER_USER_ID,
  DEMO_ISOLATED_FAMILY_USER_ID,
  DEMO_PENDING_FAMILY_USER_ID,
} from "@/demo/auth/demo-users";

export const DEMO_ELDER_SAVITA_ID = "elder-demo-savita-kulkarni";
export const DEMO_ELDER_MOHAN_ID = "elder-demo-mohan-deshmukh";

export function createSeedElders(seededAt: string): {
  elders: ElderProfile[];
  familyMemberships: FamilyMembership[];
  caretakerAssignments: CaretakerAssignment[];
  consents: ConsentRecord[];
  invitations: InvitationSummary[];
} {
  const elders: ElderProfile[] = [
    {
      id: DEMO_ELDER_SAVITA_ID,
      userId: DEMO_ELDER_USER_ID,
      createdByUserId: DEMO_ELDER_USER_ID,
      fullName: "Savita Kulkarni",
      dateOfBirth: "1954-06-14",
      gender: "FEMALE",
      phone: "+91 98200 11001",
      preferredLanguage: "mr",
      address: "Flat 302, Paud Road, Kothrud, Pune, Maharashtra 411038",
      createdAt: seededAt,
      updatedAt: seededAt,
    },
    {
      id: DEMO_ELDER_MOHAN_ID,
      userId: DEMO_ISOLATED_ELDER_USER_ID,
      createdByUserId: DEMO_ISOLATED_FAMILY_USER_ID,
      fullName: "Mohan Deshmukh",
      dateOfBirth: "1951-02-09",
      gender: "MALE",
      phone: "+91 98200 22001",
      preferredLanguage: "mr",
      address: "Dharampeth, Nagpur, Maharashtra 440010",
      createdAt: seededAt,
      updatedAt: seededAt,
    },
  ];

  const familyMemberships: FamilyMembership[] = [
    {
      id: "fm-demo-rahul-savita",
      elderId: DEMO_ELDER_SAVITA_ID,
      familyUserId: DEMO_FAMILY_USER_ID,
      familyFullName: "Rahul Kulkarni",
      familyEmail: "rahul.kulkarni@demo.careos.local",
      relationship: "Son",
      permissionLevel: "FULL_GUARDIAN",
      status: "ACTIVE",
      createdAt: seededAt,
      updatedAt: seededAt,
    },
    {
      id: "fm-demo-ananya-savita-pending",
      elderId: DEMO_ELDER_SAVITA_ID,
      familyUserId: DEMO_PENDING_FAMILY_USER_ID,
      familyFullName: "Ananya Joshi",
      familyEmail: "ananya.joshi@demo.careos.local",
      relationship: "Niece",
      permissionLevel: "VIEW_ONLY",
      status: "PENDING",
      createdAt: seededAt,
      updatedAt: seededAt,
    },
    {
      id: "fm-demo-sneha-mohan",
      elderId: DEMO_ELDER_MOHAN_ID,
      familyUserId: DEMO_ISOLATED_FAMILY_USER_ID,
      familyFullName: "Sneha Deshmukh",
      familyEmail: "sneha.deshmukh@demo.careos.local",
      relationship: "Daughter",
      permissionLevel: "FULL_GUARDIAN",
      status: "ACTIVE",
      createdAt: seededAt,
      updatedAt: seededAt,
    },
  ];

  const caretakerAssignments: CaretakerAssignment[] = [
    {
      id: "ca-demo-meera-savita",
      elderId: DEMO_ELDER_SAVITA_ID,
      caretakerUserId: DEMO_CARETAKER_USER_ID,
      caretakerFullName: "Meera Patil",
      caretakerEmail: "meera.patil@demo.careos.local",
      permissionLevel: "CARE_ASSISTANT",
      status: "ACTIVE",
      assignedAt: seededAt,
      revokedAt: null,
    },
  ];

  const consents: ConsentRecord[] = [
    {
      id: "consent-demo-savita-care",
      elderId: DEMO_ELDER_SAVITA_ID,
      grantedByUserId: DEMO_ELDER_USER_ID,
      consentType: "CARE_COORDINATION",
      status: "GRANTED",
      grantedAt: seededAt,
      revokedAt: null,
    },
    {
      id: "consent-demo-savita-docs",
      elderId: DEMO_ELDER_SAVITA_ID,
      grantedByUserId: DEMO_ELDER_USER_ID,
      consentType: "DOCUMENT_OCR_AND_SCHEMES",
      status: "GRANTED",
      grantedAt: seededAt,
      revokedAt: null,
    },
  ];

  const invitations: InvitationSummary[] = [
    {
      id: "inv-demo-sample-1",
      elderId: DEMO_ELDER_SAVITA_ID,
      invitedByUserId: DEMO_FAMILY_USER_ID,
      inviteeEmail: "dr.desai.helper@demo.careos.local",
      intendedRole: "CARETAKER",
      relationship: "Daytime Care Assistant",
      permissionLevel: "VIEW_ONLY",
      expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
      acceptedAt: null,
      revokedAt: null,
      createdAt: seededAt,
      devPreviewToken: "DEMO-INVITE-SAVITA-2026",
    },
  ];

  return { elders, familyMemberships, caretakerAssignments, consents, invitations };
}
