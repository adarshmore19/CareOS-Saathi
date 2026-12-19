import type {
  DocumentCategory,
  ElderDocument,
  ElderDocumentDetail,
} from "@careos-saathi/shared-types";
import { buildSyntheticPreviewSvg } from "@/demo/data/documents";
import { demoNowIso, nextDemoId } from "@/demo/data/seed-helpers";
import {
  appendDemoAudit,
  DemoHttpError,
  requireDemoUser,
  requireElderAccess,
} from "@/demo/services/access";
import { loadDemoDatabase, updateDemoDatabase } from "@/demo/storage/demo-storage";

const ALLOWED_DEMO_MIME_TYPES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/svg+xml",
  "text/plain",
]);

function computeExpiryFlags(expiryDate: string | null): {
  isExpiringSoon: boolean;
  isExpired: boolean;
} {
  if (!expiryDate) return { isExpiringSoon: false, isExpired: false };
  const target = Date.parse(expiryDate);
  if (Number.isNaN(target)) return { isExpiringSoon: false, isExpired: false };
  const diffDays = Math.ceil((target - Date.now()) / 86_400_000);
  return {
    isExpired: diffDays < 0,
    isExpiringSoon: diffDays >= 0 && diffDays <= 30,
  };
}

function buildSimulatedOcrText(
  title: string,
  category: DocumentCategory,
  holderName: string,
  rawTextInput?: string
): { rawText: string; extractedFields: Record<string, unknown> } {
  const snippet = rawTextInput?.trim()
    ? rawTextInput.trim().slice(0, 600)
    : `Sample extracted text for ${title} (${category.replace(/_/g, " ")}) — Holder: ${holderName}.`;
  return {
    rawText: `DEMO SIMULATED OCR (Not processed by a live OCR server): ${snippet}`,
    extractedFields: {
      holderName,
      category,
      referenceHint: `DEMO-${category.slice(0, 4)}-${Math.floor(1000 + Math.random() * 9000)}`,
      ...(category === "INCOME_CERTIFICATE" ? { incomeAmountInr: 84000 } : {}),
    },
  };
}

export const demoDocumentService = {
  listDocuments(
    elderId: string,
    filters?: {
      category?: string;
      q?: string;
      expiringWithinDays?: number;
      includeArchived?: boolean;
    }
  ): ElderDocument[] {
    const db = loadDemoDatabase();
    const user = requireDemoUser(db);
    requireElderAccess(db, user, elderId, "VIEW_DOCUMENTS");
    const q = filters?.q?.trim().toLowerCase();
    return db.documents.filter((doc) => {
      if (doc.elderId !== elderId) return false;
      if (!filters?.includeArchived && doc.isArchived) return false;
      if (filters?.category && doc.category !== filters.category) return false;
      if (filters?.expiringWithinDays !== undefined) {
        if (!doc.expiryDate) return false;
        const diffDays = Math.ceil((Date.parse(doc.expiryDate) - Date.now()) / 86_400_000);
        if (diffDays < 0 || diffDays > filters.expiringWithinDays) return false;
      }
      if (q) {
        const hay =
          `${doc.title} ${doc.description ?? ""} ${doc.fileName} ${doc.ocrRawText ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  },

  getDocument(elderId: string, documentId: string): ElderDocumentDetail {
    const db = loadDemoDatabase();
    const user = requireDemoUser(db);
    requireElderAccess(db, user, elderId, "VIEW_DOCUMENTS");
    const doc = db.documents.find((d) => d.id === documentId && d.elderId === elderId);
    if (!doc) throw new DemoHttpError(404, "NOT_FOUND", "Document not found.");
    return doc;
  },

  async uploadDocument(elderId: string, formData: FormData): Promise<ElderDocumentDetail> {
    const file = formData.get("file");
    const title =
      String(formData.get("title") ?? "").trim() ||
      (file instanceof File ? file.name : "Uploaded Document");
    const category = String(
      formData.get("category") ?? "OTHER_GOVERNMENT_DOCUMENT"
    ) as DocumentCategory;
    const description = String(formData.get("description") ?? "").trim() || null;
    const issueDate = String(formData.get("issue_date") ?? "").trim() || null;
    const expiryDate = String(formData.get("expiry_date") ?? "").trim() || null;
    const runOcr = String(formData.get("run_ocr") ?? "true") !== "false";

    if (!(file instanceof File)) {
      throw new DemoHttpError(422, "VALIDATION_ERROR", "A file must be attached for upload.");
    }

    const mimeType = file.type || "text/plain";
    const unsupported = !ALLOWED_DEMO_MIME_TYPES.has(mimeType);
    let plainTextPreview = "";
    if (mimeType === "text/plain" && typeof file.text === "function") {
      try {
        plainTextPreview = await file.text();
      } catch {
        plainTextPreview = "";
      }
    }

    return updateDemoDatabase((db) => {
      const user = requireDemoUser(db);
      const { elder } = requireElderAccess(db, user, elderId, "MANAGE_DOCUMENTS");
      const now = demoNowIso();
      const docId = nextDemoId("doc");
      const flags = computeExpiryFlags(expiryDate);
      const ocrSim =
        runOcr && !unsupported
          ? buildSimulatedOcrText(title, category, elder.fullName, plainTextPreview)
          : null;

      const svgPreview = buildSyntheticPreviewSvg(title, `${category} · ${file.name}`, [
        `Elder: ${elder.fullName}`,
        `File: ${file.name} (${mimeType})`,
        ...(plainTextPreview ? [plainTextPreview.slice(0, 72)] : ["Synthetic local demo preview"]),
      ]);

      const doc: ElderDocumentDetail = {
        id: docId,
        elderId,
        uploadedByUserId: user.id,
        title,
        category,
        description,
        fileName: file.name,
        mimeType,
        fileSizeBytes: file.size || 1024,
        storageBucket: "demo-local-vault",
        issueDate,
        expiryDate,
        ocrStatus: unsupported ? "UNSUPPORTED" : runOcr ? "COMPLETED" : "PENDING",
        ocrProvider: runOcr && !unsupported ? "demo-simulated-ocr" : null,
        ocrRawText: ocrSim ? ocrSim.rawText : null,
        ocrExtractedFields: ocrSim ? ocrSim.extractedFields : {},
        verifiedFields: {},
        isVerifiedByUser: false,
        verifiedByUserId: null,
        verifiedAt: null,
        ocrError: unsupported ? `Unsupported file format '${mimeType}' for simulated OCR.` : null,
        isArchived: false,
        ...flags,
        createdAt: now,
        updatedAt: now,
        previewUrl: svgPreview,
        history: [
          {
            id: nextDemoId("dh"),
            documentId: docId,
            elderId,
            actorUserId: user.id,
            eventType: "UPLOADED",
            summary: `Uploaded '${file.name}' into Demo Vault.`,
            createdAt: now,
          },
          ...(ocrSim
            ? [
                {
                  id: nextDemoId("dh"),
                  documentId: docId,
                  elderId,
                  actorUserId: user.id,
                  eventType: "OCR_PROCESSED" as const,
                  summary: "Simulated local OCR extraction completed.",
                  createdAt: now,
                },
              ]
            : []),
        ],
      };

      db.documents.unshift(doc);
      db.documentContentById[docId] = {
        mimeType: "image/svg+xml",
        contentText: doc.ocrRawText ?? title,
        dataUrl: svgPreview,
      };
      appendDemoAudit(
        db,
        user,
        "DOCUMENT_UPLOADED",
        "document",
        docId,
        `Uploaded document ${title}`
      );
      return doc;
    });
  },

  updateMetadata(
    elderId: string,
    documentId: string,
    payload: {
      title?: string;
      category?: DocumentCategory;
      description?: string | null;
      issueDate?: string | null;
      expiryDate?: string | null;
      isArchived?: boolean;
    }
  ): ElderDocumentDetail {
    return updateDemoDatabase((db) => {
      const user = requireDemoUser(db);
      requireElderAccess(db, user, elderId, "MANAGE_DOCUMENTS");
      const doc = db.documents.find((d) => d.id === documentId && d.elderId === elderId);
      if (!doc) throw new DemoHttpError(404, "NOT_FOUND", "Document not found.");
      const now = demoNowIso();
      if (payload.title !== undefined) doc.title = payload.title.trim() || doc.title;
      if (payload.category !== undefined) doc.category = payload.category;
      if (payload.description !== undefined) doc.description = payload.description;
      if (payload.issueDate !== undefined) doc.issueDate = payload.issueDate;
      if (payload.expiryDate !== undefined) {
        doc.expiryDate = payload.expiryDate;
        Object.assign(doc, computeExpiryFlags(doc.expiryDate));
      }
      if (payload.isArchived !== undefined) doc.isArchived = payload.isArchived;
      doc.updatedAt = now;
      doc.history.unshift({
        id: nextDemoId("dh"),
        documentId: doc.id,
        elderId,
        actorUserId: user.id,
        eventType: payload.isArchived ? "ARCHIVED" : "METADATA_UPDATED",
        summary: payload.isArchived ? "Archived document." : "Updated document metadata.",
        createdAt: now,
      });
      return doc;
    });
  },

  rerunOcr(elderId: string, documentId: string): ElderDocumentDetail {
    return updateDemoDatabase((db) => {
      const user = requireDemoUser(db);
      const { elder } = requireElderAccess(db, user, elderId, "MANAGE_DOCUMENTS");
      const doc = db.documents.find((d) => d.id === documentId && d.elderId === elderId);
      if (!doc) throw new DemoHttpError(404, "NOT_FOUND", "Document not found.");
      const now = demoNowIso();
      if (!ALLOWED_DEMO_MIME_TYPES.has(doc.mimeType)) {
        doc.ocrStatus = "UNSUPPORTED";
        doc.ocrError = `Unsupported MIME type '${doc.mimeType}'.`;
        return doc;
      }
      const sim = buildSimulatedOcrText(doc.title, doc.category, elder.fullName);
      doc.ocrStatus = "COMPLETED";
      doc.ocrProvider = "demo-simulated-ocr";
      doc.ocrRawText = sim.rawText;
      doc.ocrExtractedFields = sim.extractedFields;
      doc.ocrError = null;
      doc.updatedAt = now;
      doc.history.unshift({
        id: nextDemoId("dh"),
        documentId: doc.id,
        elderId,
        actorUserId: user.id,
        eventType: "OCR_PROCESSED",
        summary: "Refreshed simulated OCR extraction.",
        createdAt: now,
      });
      return doc;
    });
  },

  verifyFields(
    elderId: string,
    documentId: string,
    payload: { verifiedFields: Record<string, unknown>; markVerified: boolean }
  ): ElderDocumentDetail {
    return updateDemoDatabase((db) => {
      const user = requireDemoUser(db);
      requireElderAccess(db, user, elderId, "MANAGE_DOCUMENTS");
      const doc = db.documents.find((d) => d.id === documentId && d.elderId === elderId);
      if (!doc) throw new DemoHttpError(404, "NOT_FOUND", "Document not found.");
      const now = demoNowIso();
      doc.verifiedFields = { ...payload.verifiedFields };
      doc.isVerifiedByUser = payload.markVerified;
      doc.verifiedByUserId = payload.markVerified ? user.id : null;
      doc.verifiedAt = payload.markVerified ? now : null;
      doc.updatedAt = now;
      doc.history.unshift({
        id: nextDemoId("dh"),
        documentId: doc.id,
        elderId,
        actorUserId: user.id,
        eventType: "FIELDS_CORRECTED",
        summary: "Manual review saved; original OCR text preserved.",
        createdAt: now,
      });
      return doc;
    });
  },

  getDocumentBlob(elderId: string, documentId: string): { blob: Blob; mimeType: string } {
    const doc = this.getDocument(elderId, documentId);
    const db = loadDemoDatabase();
    const binary = db.documentContentById[documentId];
    const svgString = decodeURIComponent(
      (binary?.dataUrl ?? doc.previewUrl).replace(/^data:image\/svg\+xml;charset=utf-8,/, "")
    );
    const mimeType = "image/svg+xml";
    const blob = new Blob([svgString], { type: mimeType });
    return { blob, mimeType };
  },

  deleteDocument(elderId: string, documentId: string): { deleted: string } {
    return updateDemoDatabase((db) => {
      const user = requireDemoUser(db);
      requireElderAccess(db, user, elderId, "MANAGE_DOCUMENTS");
      const idx = db.documents.findIndex((d) => d.id === documentId && d.elderId === elderId);
      if (idx === -1) throw new DemoHttpError(404, "NOT_FOUND", "Document not found.");
      const removed = db.documents[idx]!;
      db.documents.splice(idx, 1);
      delete db.documentContentById[documentId];
      appendDemoAudit(
        db,
        user,
        "DOCUMENT_DELETED",
        "document",
        documentId,
        `Deleted document ${removed.title}`
      );
      return { deleted: documentId };
    });
  },
};
