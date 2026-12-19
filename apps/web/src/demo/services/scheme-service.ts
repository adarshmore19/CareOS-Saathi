import type {
  GovernmentScheme,
  SavedScheme,
  SchemeCompareResult,
} from "@careos-saathi/shared-types";
import { demoNowIso, nextDemoId } from "@/demo/data/seed-helpers";
import { DemoHttpError, requireDemoUser } from "@/demo/services/access";
import { loadDemoDatabase, updateDemoDatabase } from "@/demo/storage/demo-storage";

export const demoSchemeService = {
  listSchemes(filters?: {
    category?: string;
    authorityLevel?: string;
    stateCode?: string;
    q?: string;
  }): GovernmentScheme[] {
    const db = loadDemoDatabase();
    const user = requireDemoUser(db);
    const savedIds = new Set((db.savedSchemesByUser[user.id] ?? []).map((s) => s.scheme.id));
    const q = filters?.q?.trim().toLowerCase();

    return db.schemes
      .filter((scheme) => {
        if (!scheme.isActive) return false;
        if (filters?.category && scheme.category !== filters.category) return false;
        if (filters?.authorityLevel && scheme.authorityLevel !== filters.authorityLevel) {
          return false;
        }
        if (
          filters?.stateCode &&
          scheme.stateCode &&
          scheme.stateCode.toLowerCase() !== filters.stateCode.trim().toLowerCase()
        ) {
          return false;
        }
        if (q) {
          const hay =
            `${scheme.title} ${scheme.titleHi ?? ""} ${scheme.titleMr ?? ""} ${scheme.authority} ${scheme.description} ${scheme.benefitsSummary}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .map((s) => ({ ...s, isSaved: savedIds.has(s.id) }));
  },

  getScheme(schemeId: string): GovernmentScheme {
    const db = loadDemoDatabase();
    const user = requireDemoUser(db);
    const scheme = db.schemes.find((s) => s.id === schemeId);
    if (!scheme) throw new DemoHttpError(404, "NOT_FOUND", "Scheme not found.");
    const savedIds = new Set((db.savedSchemesByUser[user.id] ?? []).map((s) => s.scheme.id));
    return { ...scheme, isSaved: savedIds.has(scheme.id) };
  },

  listSavedSchemes(): SavedScheme[] {
    const db = loadDemoDatabase();
    const user = requireDemoUser(db);
    return db.savedSchemesByUser[user.id] ?? [];
  },

  saveScheme(
    schemeId: string,
    payload: { elderId?: string | null; notes?: string | null }
  ): SavedScheme {
    return updateDemoDatabase((db) => {
      const user = requireDemoUser(db);
      const scheme = db.schemes.find((s) => s.id === schemeId);
      if (!scheme) throw new DemoHttpError(404, "NOT_FOUND", "Scheme not found.");
      const list = db.savedSchemesByUser[user.id] ?? [];
      const existing = list.find((s) => s.scheme.id === schemeId);
      if (existing) return existing;
      const saved: SavedScheme = {
        id: nextDemoId("saved"),
        userId: user.id,
        elderId: payload.elderId ?? null,
        scheme: { ...scheme, isSaved: true },
        notes: payload.notes ?? null,
        createdAt: demoNowIso(),
      };
      list.unshift(saved);
      db.savedSchemesByUser[user.id] = list;
      return saved;
    });
  },

  unsaveScheme(schemeId: string): { removed: string } {
    return updateDemoDatabase((db) => {
      const user = requireDemoUser(db);
      const list = db.savedSchemesByUser[user.id] ?? [];
      db.savedSchemesByUser[user.id] = list.filter((s) => s.scheme.id !== schemeId);
      return { removed: schemeId };
    });
  },

  compareSchemes(schemeIds: string[]): SchemeCompareResult {
    const db = loadDemoDatabase();
    requireDemoUser(db);
    const matched = db.schemes.filter((s) => schemeIds.includes(s.id));
    const docSet = new Set<string>();
    for (const s of matched) {
      for (const cat of s.requiredDocumentCategories) docSet.add(cat);
    }
    return {
      schemes: matched,
      allRequiredDocuments: Array.from(docSet),
    };
  },
};
