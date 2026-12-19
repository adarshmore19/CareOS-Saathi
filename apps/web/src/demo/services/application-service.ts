import type {
  ApplicationStatus,
  BenefitApplication,
  DocumentCategory,
  SubmissionMode,
} from "@careos-saathi/shared-types";
import { demoNowIso, nextDemoId } from "@/demo/data/seed-helpers";
import {
  appendDemoAudit,
  DemoHttpError,
  requireDemoUser,
  requireElderAccess,
} from "@/demo/services/access";
import { loadDemoDatabase, updateDemoDatabase } from "@/demo/storage/demo-storage";

export const demoApplicationService = {
  listApplications(elderId: string): BenefitApplication[] {
    const db = loadDemoDatabase();
    const user = requireDemoUser(db);
    requireElderAccess(db, user, elderId, "VIEW_PROFILE");
    return db.applications
      .filter((a) => a.elderId === elderId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  },

  createApplication(
    elderId: string,
    payload: {
      schemeId: string;
      eligibilityEvaluationId?: string | null;
      applicantSnapshot?: Record<string, unknown>;
      submissionMode?: SubmissionMode;
      documentIds?: string[];
      nextFollowupAt?: string | null;
      notes?: string | null;
    }
  ): BenefitApplication {
    return updateDemoDatabase((db) => {
      const user = requireDemoUser(db);
      requireElderAccess(db, user, elderId, "MANAGE_APPLICATIONS");
      const scheme = db.schemes.find((s) => s.id === payload.schemeId);
      if (!scheme) throw new DemoHttpError(404, "NOT_FOUND", "Scheme not found.");
      const now = demoNowIso();
      const appId = nextDemoId("app");

      const attachedDocuments = (payload.documentIds ?? []).map((docId) => {
        const doc = db.documents.find((d) => d.id === docId && d.elderId === elderId);
        if (!doc) {
          throw new DemoHttpError(404, "NOT_FOUND", `Document '${docId}' not found for elder.`);
        }
        return {
          id: nextDemoId("appdoc"),
          applicationId: appId,
          documentId: doc.id,
          elderId,
          requiredCategory: doc.category,
          attachedByUserId: user.id,
          notes: null,
          documentTitle: doc.title,
          documentCategory: doc.category,
          createdAt: now,
        };
      });

      const app: BenefitApplication = {
        id: appId,
        elderId,
        schemeId: scheme.id,
        schemeTitle: scheme.title,
        eligibilityEvaluationId: payload.eligibilityEvaluationId ?? null,
        createdByUserId: user.id,
        status: "DRAFT",
        applicantSnapshot: payload.applicantSnapshot ?? {},
        submissionMode: payload.submissionMode ?? "GUIDED_MANUAL",
        officialPortalUrl: scheme.officialSourceUrl,
        manualSubmissionNotice:
          "DEMO RECORD — Simulated benefit application tracking. No official government submission occurs.",
        externalReferenceNumber: null,
        submittedAt: null,
        lastStatusChangedAt: now,
        nextFollowupAt: payload.nextFollowupAt ?? null,
        attachedDocuments,
        history: [
          {
            id: nextDemoId("apphist"),
            applicationId: appId,
            elderId,
            changedByUserId: user.id,
            fromStatus: null,
            toStatus: "DRAFT",
            notes: payload.notes ?? "Application draft created in Demo Mode.",
            createdAt: now,
          },
        ],
        createdAt: now,
        updatedAt: now,
      };

      db.applications.unshift(app);
      appendDemoAudit(
        db,
        user,
        "APPLICATION_CREATED",
        "benefit_application",
        app.id,
        `Created application draft for ${scheme.title}`
      );
      return app;
    });
  },

  updateApplication(
    elderId: string,
    applicationId: string,
    payload: {
      status?: ApplicationStatus;
      applicantSnapshot?: Record<string, unknown>;
      submissionMode?: SubmissionMode;
      externalReferenceNumber?: string | null;
      nextFollowupAt?: string | null;
      notes?: string | null;
    }
  ): BenefitApplication {
    return updateDemoDatabase((db) => {
      const user = requireDemoUser(db);
      requireElderAccess(db, user, elderId, "MANAGE_APPLICATIONS");
      const app = db.applications.find((a) => a.id === applicationId && a.elderId === elderId);
      if (!app) throw new DemoHttpError(404, "NOT_FOUND", "Benefit application not found.");

      const now = demoNowIso();
      if (payload.applicantSnapshot) app.applicantSnapshot = payload.applicantSnapshot;
      if (payload.submissionMode) app.submissionMode = payload.submissionMode;
      if (payload.externalReferenceNumber !== undefined) {
        app.externalReferenceNumber = payload.externalReferenceNumber;
      }
      if (payload.nextFollowupAt !== undefined) app.nextFollowupAt = payload.nextFollowupAt;

      if (payload.status && payload.status !== app.status) {
        const previous = app.status;
        app.status = payload.status;
        app.lastStatusChangedAt = now;
        if (payload.status === "SUBMITTED" && !app.submittedAt) {
          app.submittedAt = now;
          if (!app.externalReferenceNumber) {
            app.externalReferenceNumber = `DEMO-REF-${Math.floor(10000 + Math.random() * 90000)}`;
          }
        }
        app.history.unshift({
          id: nextDemoId("apphist"),
          applicationId: app.id,
          elderId,
          changedByUserId: user.id,
          fromStatus: previous,
          toStatus: payload.status,
          notes: payload.notes ?? `Transitioned to ${payload.status}.`,
          createdAt: now,
        });
      }

      app.updatedAt = now;
      appendDemoAudit(
        db,
        user,
        "APPLICATION_UPDATED",
        "benefit_application",
        app.id,
        `Updated application status to ${app.status}`
      );
      return app;
    });
  },

  attachDocument(
    elderId: string,
    applicationId: string,
    payload: {
      documentId: string;
      requiredCategory?: DocumentCategory | null;
      notes?: string | null;
    }
  ): BenefitApplication {
    return updateDemoDatabase((db) => {
      const user = requireDemoUser(db);
      requireElderAccess(db, user, elderId, "MANAGE_APPLICATIONS");
      const app = db.applications.find((a) => a.id === applicationId && a.elderId === elderId);
      if (!app) throw new DemoHttpError(404, "NOT_FOUND", "Application not found.");
      const doc = db.documents.find((d) => d.id === payload.documentId && d.elderId === elderId);
      if (!doc) throw new DemoHttpError(404, "NOT_FOUND", "Document not found for elder.");
      const now = demoNowIso();
      if (!app.attachedDocuments.some((d) => d.documentId === doc.id)) {
        app.attachedDocuments.push({
          id: nextDemoId("appdoc"),
          applicationId: app.id,
          documentId: doc.id,
          elderId,
          requiredCategory: payload.requiredCategory ?? doc.category,
          attachedByUserId: user.id,
          notes: payload.notes ?? null,
          documentTitle: doc.title,
          documentCategory: doc.category,
          createdAt: now,
        });
      }
      app.updatedAt = now;
      return app;
    });
  },
};
