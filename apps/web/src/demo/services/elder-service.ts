import type {
  ConsentRecord,
  ElderProfile,
  ElderRelationshipsBundle,
  FamilyMembership,
  InvitationSummary,
  OnboardingResult,
  ProfileSummary,
  SupportedLanguage,
  UserRole,
} from "@careos-saathi/shared-types";
import { demoNowIso, nextDemoId } from "@/demo/data/seed-helpers";
import {
  appendDemoAudit,
  attachElderPermissions,
  DemoHttpError,
  requireDemoUser,
  requireElderAccess,
} from "@/demo/services/access";
import { loadDemoDatabase, updateDemoDatabase } from "@/demo/storage/demo-storage";

export const demoElderService = {
  getMyProfile(): ProfileSummary {
    const db = loadDemoDatabase();
    return requireDemoUser(db);
  },

  updateMyProfile(payload: {
    fullName?: string;
    phone?: string | null;
    preferredLanguage?: SupportedLanguage;
  }): ProfileSummary {
    return updateDemoDatabase((db) => {
      const user = requireDemoUser(db);
      const target = db.users.find((u) => u.id === user.id)!;
      if (payload.fullName !== undefined) {
        if (!payload.fullName.trim()) {
          throw new DemoHttpError(422, "VALIDATION_ERROR", "Full name cannot be empty.");
        }
        target.fullName = payload.fullName.trim();
      }
      if (payload.phone !== undefined) target.phone = payload.phone;
      if (payload.preferredLanguage !== undefined) {
        target.preferredLanguage = payload.preferredLanguage;
      }
      target.updatedAt = demoNowIso();
      appendDemoAudit(
        db,
        target,
        "PROFILE_UPDATED",
        "profile",
        target.id,
        "Updated profile settings"
      );
      return target;
    });
  },

  completeOnboarding(payload: {
    role: UserRole;
    fullName: string;
    phone?: string | null;
    preferredLanguage: SupportedLanguage;
    createElderProfile?: boolean;
    elderFullName?: string;
    elderDateOfBirth?: string | null;
    elderGender?: string | null;
    elderAddress?: string | null;
    relationship?: string;
    invitationToken?: string | null;
    acceptedConsent?: boolean;
  }): OnboardingResult {
    return updateDemoDatabase((db) => {
      const user = requireDemoUser(db);
      const target = db.users.find((u) => u.id === user.id)!;
      target.fullName = payload.fullName.trim() || target.fullName;
      target.phone = payload.phone ?? target.phone;
      target.preferredLanguage = payload.preferredLanguage;
      target.onboardingCompleted = true;
      if (!target.roles.includes(payload.role)) {
        target.roles = [payload.role];
      }
      target.updatedAt = demoNowIso();

      let createdElder: ElderProfile | null = null;
      if (payload.createElderProfile && payload.elderFullName?.trim()) {
        const now = demoNowIso();
        createdElder = {
          id: nextDemoId("elder"),
          userId: payload.role === "ELDER" ? target.id : null,
          createdByUserId: target.id,
          fullName: payload.elderFullName.trim(),
          dateOfBirth: payload.elderDateOfBirth ?? null,
          gender: payload.elderGender ?? null,
          phone: payload.phone ?? null,
          preferredLanguage: payload.preferredLanguage,
          address: payload.elderAddress ?? null,
          createdAt: now,
          updatedAt: now,
        };
        db.elders.push(createdElder);
      }

      return {
        profile: target,
        elderProfile: createdElder,
        consentRecorded: Boolean(payload.acceptedConsent),
      };
    });
  },

  listElders(): ElderProfile[] {
    const db = loadDemoDatabase();
    const user = requireDemoUser(db);
    return db.elders
      .map((elder) => attachElderPermissions(db, user, elder))
      .filter((item): item is ElderProfile => item !== null);
  },

  getElder(elderId: string): ElderProfile {
    const db = loadDemoDatabase();
    const user = requireDemoUser(db);
    return requireElderAccess(db, user, elderId, "VIEW_PROFILE").elder;
  },

  createElder(payload: {
    fullName: string;
    dateOfBirth?: string | null;
    gender?: string | null;
    phone?: string | null;
    preferredLanguage?: SupportedLanguage;
    address?: string | null;
    relationship?: string | null;
  }): ElderProfile {
    if (!payload.fullName.trim()) {
      throw new DemoHttpError(422, "VALIDATION_ERROR", "Elder full name is required.");
    }
    return updateDemoDatabase((db) => {
      const user = requireDemoUser(db);
      if (
        user.roles.includes("CARETAKER") &&
        !user.roles.includes("FAMILY") &&
        !user.roles.includes("ELDER")
      ) {
        throw new DemoHttpError(
          403,
          "FORBIDDEN",
          "Caretakers cannot create new elder profiles directly."
        );
      }
      const now = demoNowIso();
      const created: ElderProfile = {
        id: nextDemoId("elder"),
        userId: user.roles.includes("ELDER") ? user.id : null,
        createdByUserId: user.id,
        fullName: payload.fullName.trim(),
        dateOfBirth: payload.dateOfBirth ?? null,
        gender: payload.gender ?? null,
        phone: payload.phone ?? null,
        preferredLanguage: payload.preferredLanguage ?? "en",
        address: payload.address ?? null,
        createdAt: now,
        updatedAt: now,
      };
      db.elders.push(created);

      if (user.roles.includes("FAMILY")) {
        db.familyMemberships.push({
          id: nextDemoId("fm"),
          elderId: created.id,
          familyUserId: user.id,
          familyFullName: user.fullName,
          familyEmail: user.email,
          relationship: payload.relationship ?? "Guardian",
          permissionLevel: "FULL_GUARDIAN",
          status: "ACTIVE",
          createdAt: now,
          updatedAt: now,
        });
      }

      appendDemoAudit(
        db,
        user,
        "ELDER_CREATED",
        "elder_profile",
        created.id,
        `Created elder profile ${created.fullName}`
      );
      return requireElderAccess(db, user, created.id).elder;
    });
  },

  updateElder(
    elderId: string,
    payload: {
      fullName?: string;
      dateOfBirth?: string | null;
      gender?: string | null;
      phone?: string | null;
      preferredLanguage?: SupportedLanguage;
      address?: string | null;
    }
  ): ElderProfile {
    return updateDemoDatabase((db) => {
      const user = requireDemoUser(db);
      requireElderAccess(db, user, elderId, "EDIT_PROFILE");
      const target = db.elders.find((e) => e.id === elderId)!;
      if (payload.fullName !== undefined)
        target.fullName = payload.fullName.trim() || target.fullName;
      if (payload.dateOfBirth !== undefined) target.dateOfBirth = payload.dateOfBirth;
      if (payload.gender !== undefined) target.gender = payload.gender;
      if (payload.phone !== undefined) target.phone = payload.phone;
      if (payload.preferredLanguage !== undefined)
        target.preferredLanguage = payload.preferredLanguage;
      if (payload.address !== undefined) target.address = payload.address;
      target.updatedAt = demoNowIso();
      appendDemoAudit(
        db,
        user,
        "ELDER_UPDATED",
        "elder_profile",
        elderId,
        `Updated elder profile ${target.fullName}`
      );
      return requireElderAccess(db, user, elderId).elder;
    });
  },

  getRelationships(elderId: string): ElderRelationshipsBundle {
    const db = loadDemoDatabase();
    const user = requireDemoUser(db);
    requireElderAccess(db, user, elderId, "VIEW_PROFILE");
    return {
      elderId,
      familyMemberships: db.familyMemberships.filter((m) => m.elderId === elderId),
      caretakerAssignments: db.caretakerAssignments.filter((a) => a.elderId === elderId),
      invitations: db.invitations.filter((inv) => inv.elderId === elderId),
    };
  },

  createInvitation(
    elderId: string,
    payload: {
      inviteeEmail: string;
      intendedRole: "FAMILY" | "CARETAKER";
      relationship?: string | null;
      permissionLevel: string;
    }
  ): InvitationSummary {
    if (!payload.inviteeEmail.includes("@")) {
      throw new DemoHttpError(422, "VALIDATION_ERROR", "Valid invitee email is required.");
    }
    return updateDemoDatabase((db) => {
      const user = requireDemoUser(db);
      requireElderAccess(db, user, elderId, "MANAGE_FAMILY");
      const now = demoNowIso();
      const token = `DEMO-INV-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
      const inv: InvitationSummary = {
        id: nextDemoId("inv"),
        elderId,
        invitedByUserId: user.id,
        inviteeEmail: payload.inviteeEmail.trim().toLowerCase(),
        intendedRole: payload.intendedRole,
        relationship: payload.relationship ?? null,
        permissionLevel: payload.permissionLevel,
        expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
        acceptedAt: null,
        revokedAt: null,
        createdAt: now,
        devPreviewToken: token,
      };
      db.invitations.unshift(inv);
      appendDemoAudit(
        db,
        user,
        "INVITATION_CREATED",
        "invitation",
        inv.id,
        `Invited ${inv.inviteeEmail} as ${inv.intendedRole}`
      );
      return inv;
    });
  },

  acceptInvitation(token: string): InvitationSummary {
    return updateDemoDatabase((db) => {
      const user = requireDemoUser(db);
      const inv = db.invitations.find(
        (item) =>
          (item.devPreviewToken === token.trim() || item.id === token.trim()) &&
          item.acceptedAt === null &&
          item.revokedAt === null
      );
      if (!inv) {
        throw new DemoHttpError(404, "NOT_FOUND", "Pending demo invitation token not found.");
      }
      const now = demoNowIso();
      inv.acceptedAt = now;
      if (inv.intendedRole === "FAMILY") {
        db.familyMemberships.push({
          id: nextDemoId("fm"),
          elderId: inv.elderId,
          familyUserId: user.id,
          familyFullName: user.fullName,
          familyEmail: user.email,
          relationship: inv.relationship ?? "Family Member",
          permissionLevel:
            inv.permissionLevel === "FULL_GUARDIAN" || inv.permissionLevel === "CARE_MANAGER"
              ? inv.permissionLevel
              : "VIEW_ONLY",
          status: "ACTIVE",
          createdAt: now,
          updatedAt: now,
        });
      } else {
        db.caretakerAssignments.push({
          id: nextDemoId("ca"),
          elderId: inv.elderId,
          caretakerUserId: user.id,
          caretakerFullName: user.fullName,
          caretakerEmail: user.email,
          permissionLevel:
            inv.permissionLevel === "CARE_ASSISTANT" ? "CARE_ASSISTANT" : "VIEW_ONLY",
          status: "ACTIVE",
          assignedAt: now,
          revokedAt: null,
        });
      }
      appendDemoAudit(
        db,
        user,
        "INVITATION_ACCEPTED",
        "invitation",
        inv.id,
        `Accepted invitation as ${inv.intendedRole}`
      );
      return inv;
    });
  },

  revokeInvitation(invitationId: string): InvitationSummary {
    return updateDemoDatabase((db) => {
      const user = requireDemoUser(db);
      const inv = db.invitations.find((item) => item.id === invitationId);
      if (!inv) {
        throw new DemoHttpError(404, "NOT_FOUND", "Invitation not found.");
      }
      requireElderAccess(db, user, inv.elderId, "MANAGE_FAMILY");
      inv.revokedAt = demoNowIso();
      appendDemoAudit(
        db,
        user,
        "INVITATION_REVOKED",
        "invitation",
        inv.id,
        `Revoked invitation ${inv.inviteeEmail}`
      );
      return inv;
    });
  },

  requestFamilyConnection(payload: { elderEmail: string; relationship: string }): {
    message: string;
  } {
    const db = loadDemoDatabase();
    requireDemoUser(db);
    return {
      message: `Demo connection request logged for ${payload.elderEmail.trim()} (${payload.relationship}).`,
    };
  },

  approveFamilyMembership(membershipId: string, permissionLevel: string): FamilyMembership {
    return updateDemoDatabase((db) => {
      const user = requireDemoUser(db);
      const membership = db.familyMemberships.find((m) => m.id === membershipId);
      if (!membership) throw new DemoHttpError(404, "NOT_FOUND", "Membership not found.");
      requireElderAccess(db, user, membership.elderId, "MANAGE_FAMILY");
      membership.status = "ACTIVE";
      membership.updatedAt = demoNowIso();
      if (
        permissionLevel === "VIEW_ONLY" ||
        permissionLevel === "CARE_MANAGER" ||
        permissionLevel === "FULL_GUARDIAN"
      ) {
        membership.permissionLevel = permissionLevel;
      }
      appendDemoAudit(
        db,
        user,
        "MEMBERSHIP_APPROVED",
        "family_membership",
        membership.id,
        `Approved ${membership.familyFullName ?? "member"}`
      );
      return membership;
    });
  },

  revokeFamilyMembership(membershipId: string): FamilyMembership {
    return updateDemoDatabase((db) => {
      const user = requireDemoUser(db);
      const membership = db.familyMemberships.find((m) => m.id === membershipId);
      if (!membership) throw new DemoHttpError(404, "NOT_FOUND", "Membership not found.");
      requireElderAccess(db, user, membership.elderId, "MANAGE_FAMILY");
      membership.status = "REVOKED";
      membership.updatedAt = demoNowIso();
      appendDemoAudit(
        db,
        user,
        "MEMBERSHIP_REVOKED",
        "family_membership",
        membership.id,
        `Revoked ${membership.familyFullName ?? "member"}`
      );
      return membership;
    });
  },

  revokeCaretakerAssignment(assignmentId: string): { id: string; status: string } {
    return updateDemoDatabase((db) => {
      const user = requireDemoUser(db);
      const assignment = db.caretakerAssignments.find((a) => a.id === assignmentId);
      if (!assignment) throw new DemoHttpError(404, "NOT_FOUND", "Caretaker assignment not found.");
      requireElderAccess(db, user, assignment.elderId, "MANAGE_FAMILY");
      assignment.status = "REVOKED";
      assignment.revokedAt = demoNowIso();
      appendDemoAudit(
        db,
        user,
        "CARETAKER_REVOKED",
        "caretaker_assignment",
        assignment.id,
        `Revoked caretaker ${assignment.caretakerFullName ?? assignment.id}`
      );
      return assignment;
    });
  },

  listConsents(elderId: string): ConsentRecord[] {
    const db = loadDemoDatabase();
    const user = requireDemoUser(db);
    requireElderAccess(db, user, elderId, "VIEW_PROFILE");
    return db.consents.filter((c) => c.elderId === elderId);
  },

  grantConsent(elderId: string, payload: { consentType: string }): ConsentRecord {
    return updateDemoDatabase((db) => {
      const user = requireDemoUser(db);
      requireElderAccess(db, user, elderId, "EDIT_PROFILE");
      const now = demoNowIso();
      const consent: ConsentRecord = {
        id: nextDemoId("consent"),
        elderId,
        grantedByUserId: user.id,
        consentType: payload.consentType,
        status: "GRANTED",
        grantedAt: now,
        revokedAt: null,
      };
      db.consents.unshift(consent);
      appendDemoAudit(
        db,
        user,
        "CONSENT_GRANTED",
        "consent_record",
        consent.id,
        `Granted consent ${consent.consentType}`
      );
      return consent;
    });
  },

  revokeConsent(elderId: string, consentId: string): ConsentRecord {
    return updateDemoDatabase((db) => {
      const user = requireDemoUser(db);
      requireElderAccess(db, user, elderId, "EDIT_PROFILE");
      const consent = db.consents.find((c) => c.id === consentId && c.elderId === elderId);
      if (!consent) throw new DemoHttpError(404, "NOT_FOUND", "Consent record not found.");
      consent.status = "REVOKED";
      consent.revokedAt = demoNowIso();
      appendDemoAudit(
        db,
        user,
        "CONSENT_REVOKED",
        "consent_record",
        consent.id,
        `Revoked consent ${consent.consentType}`
      );
      return consent;
    });
  },
};
