import type {
  AdminAuditLogItem,
  AdminOverview,
  ApplicationStatus,
  AuthorityLevel,
  BenefitApplication,
  CareNotification,
  ElderDocument,
  ElderProfile,
  GovernmentScheme,
  ProfileSummary,
  SchemeCategory,
  SchemeSourceType,
  SupportedLanguage,
  VoiceCapabilities,
  VoiceInterpretResult,
} from "@careos-saathi/shared-types";
import { demoNowIso, nextDemoId } from "@/demo/data/seed-helpers";
import {
  appendDemoAudit,
  DemoHttpError,
  requireAdminRole,
  requireDemoUser,
} from "@/demo/services/access";
import { loadDemoDatabase, updateDemoDatabase } from "@/demo/storage/demo-storage";
import type { DemoActivityLogItem, DemoAdminAnalytics } from "@/demo/types/demo-types";

export const demoVoiceService = {
  getCapabilities(): VoiceCapabilities {
    const db = loadDemoDatabase();
    requireDemoUser(db);
    return {
      providerMode: "demo-browser-speech-fallback",
      supportedLanguages: ["mr", "hi", "en"],
      browserSpeechRecommended: true,
      serverSttConfigured: false,
      privacyNotice:
        "DEMO MODE VOICE INTERPRETER: Simulated locally in your browser using deterministic rules. No audio or voice request is transmitted to a live backend or external AI service.",
    };
  },

  interpret(payload: {
    transcript: string;
    language: SupportedLanguage;
    elderId?: string | null;
  }): VoiceInterpretResult {
    const db = loadDemoDatabase();
    requireDemoUser(db);
    const text = payload.transcript.toLowerCase();

    let intent = "GENERAL_HELP";
    let targetRoute: string | null = "/dashboard";
    let spokenResponse =
      payload.language === "mr"
        ? "डेमो मोड सक्रिय आहे. आपण औषधे, अपॉइंटमेंट्स किंवा शासकीय योजना पाहू शकता."
        : payload.language === "hi"
          ? "डेमो मोड सक्रिय है। आप दवाइयाँ, अपॉइंटमेंट या सरकारी योजनाएँ देख सकते हैं।"
          : "Demo assistant is active locally. You can review medications, appointments, or government schemes.";

    if (
      text.includes("med") ||
      text.includes("pill") ||
      text.includes("औषध") ||
      text.includes("दवा")
    ) {
      intent = "NAVIGATE_MEDICATIONS";
      targetRoute = "/medications";
      spokenResponse =
        payload.language === "mr"
          ? "सविता कुलकर्णी यांची आजची सकाळची आणि संध्याकाळची औषधे औषधे विभागात उपलब्ध आहेत."
          : payload.language === "hi"
            ? "आज की दवाइयों का शेड्यूल और रिमाइंडर दवाइयाँ अनुभाग में तैयार हैं।"
            : "Today's medication checklist and dosage schedule are ready in Medications.";
    } else if (
      text.includes("appoint") ||
      text.includes("doctor") ||
      text.includes("अपॉइंट") ||
      text.includes("डॉक्टर")
    ) {
      intent = "NAVIGATE_APPOINTMENTS";
      targetRoute = "/my-care";
      spokenResponse =
        payload.language === "mr"
          ? "पुढील कार्डिओलॉजी अपॉइंटमेंट रुबी हॉल क्लिनिक येथे नियोजित आहे."
          : payload.language === "hi"
            ? "अगली डॉक्टर अपॉइंटमेंट रूबी हॉल क्लिनिक में निर्धारित है।"
            : "The next scheduled doctor appointment is listed under My Care.";
    } else if (
      text.includes("scheme") ||
      text.includes("eligib") ||
      text.includes("pension") ||
      text.includes("योजना")
    ) {
      intent = "NAVIGATE_SCHEMES";
      targetRoute = "/schemes";
      spokenResponse =
        payload.language === "mr"
          ? "श्रावणबाळ निवृत्तीवेतन आणि आयुष्मान भारत योजना डेमो पात्रता तपासणीसाठी उपलब्ध आहेत."
          : payload.language === "hi"
            ? "श्रवणबाल पेंशन और आयुष्मान भारत योजनाएँ डेमो पात्रता जाँच के लिए उपलब्ध हैं।"
            : "Shravanbal Pension and Ayushman Bharat Senior schemes are ready in Government Schemes.";
    } else if (text.includes("doc") || text.includes("aadhaar") || text.includes("कागद")) {
      intent = "NAVIGATE_DOCUMENTS";
      targetRoute = "/documents";
      spokenResponse = "Opening synthetic demo document vault.";
    }

    return {
      transcript: payload.transcript,
      language: payload.language,
      intent,
      confidence: 0.92,
      spokenResponse,
      requiresConfirmation: false,
      confirmationPrompt: null,
      targetRoute,
      suggestedPayload: { elderId: payload.elderId ?? null, simulated: true },
      providerMode: "demo-local-deterministic",
    };
  },
};

export const demoAdminService = {
  getOverview(): AdminOverview {
    const db = loadDemoDatabase();
    const user = requireDemoUser(db);
    requireAdminRole(user);
    return {
      totalProfiles: db.users.length,
      totalElders: db.elders.length,
      totalDocuments: db.documents.filter((d) => !d.isArchived).length,
      totalSchemes: db.schemes.length,
      verifiedSchemes: db.schemes.filter((s) => s.isVerified).length,
      totalApplications: db.applications.length,
      storageMode: "demo-local-storage",
      ocrProvider: "demo-simulated-ocr",
      voiceProvider: "demo-local-deterministic",
      emailProvider: "demo-preview-only",
    };
  },

  getAnalytics(): DemoAdminAnalytics {
    const db = loadDemoDatabase();
    const user = requireDemoUser(db);
    requireAdminRole(user);
    const applicationsByStatus: Record<string, number> = {};
    for (const app of db.applications) {
      applicationsByStatus[app.status] = (applicationsByStatus[app.status] ?? 0) + 1;
    }
    const roleBreakdown = { ELDER: 0, FAMILY: 0, CARETAKER: 0, ADMIN: 0 };
    for (const u of db.users) {
      for (const role of u.roles) roleBreakdown[role] += 1;
    }
    return {
      overview: this.getOverview(),
      activeMedications: db.medications.filter((m) => m.status === "ACTIVE").length,
      upcomingAppointments: db.appointments.filter((a) => a.status === "SCHEDULED").length,
      openCareTasks: db.careTasks.filter(
        (t) => t.status === "PENDING" || t.status === "IN_PROGRESS"
      ).length,
      pendingInvitations: db.invitations.filter(
        (i) => i.acceptedAt === null && i.revokedAt === null
      ).length,
      applicationsByStatus,
      roleBreakdown,
    };
  },

  listUsers(): ProfileSummary[] {
    const db = loadDemoDatabase();
    const user = requireDemoUser(db);
    requireAdminRole(user);
    return db.users;
  },

  listAllElders(): ElderProfile[] {
    const db = loadDemoDatabase();
    const user = requireDemoUser(db);
    requireAdminRole(user);
    return db.elders;
  },

  listAllDocuments(): ElderDocument[] {
    const db = loadDemoDatabase();
    const user = requireDemoUser(db);
    requireAdminRole(user);
    return db.documents;
  },

  listAllApplications(): BenefitApplication[] {
    const db = loadDemoDatabase();
    const user = requireDemoUser(db);
    requireAdminRole(user);
    return db.applications;
  },

  reviewApplication(
    applicationId: string,
    payload: { status: ApplicationStatus; notes?: string }
  ): BenefitApplication {
    return updateDemoDatabase((db) => {
      const user = requireDemoUser(db);
      requireAdminRole(user);
      const app = db.applications.find((a) => a.id === applicationId);
      if (!app) throw new DemoHttpError(404, "NOT_FOUND", "Demo application not found.");
      const now = demoNowIso();
      const prev = app.status;
      app.status = payload.status;
      app.lastStatusChangedAt = now;
      app.updatedAt = now;
      app.history.unshift({
        id: nextDemoId("apphist"),
        applicationId: app.id,
        elderId: app.elderId,
        changedByUserId: user.id,
        fromStatus: prev,
        toStatus: payload.status,
        notes: payload.notes ?? `Demo admin review set status to ${payload.status}.`,
        createdAt: now,
      });
      appendDemoAudit(
        db,
        user,
        "ADMIN_APPLICATION_REVIEWED",
        "benefit_application",
        app.id,
        `Admin transitioned ${app.schemeTitle ?? app.id} to ${payload.status}`
      );
      return app;
    });
  },

  listAllNotifications(): CareNotification[] {
    const db = loadDemoDatabase();
    const user = requireDemoUser(db);
    requireAdminRole(user);
    return Object.values(db.notificationsByUser)
      .flat()
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  listSchemes(): GovernmentScheme[] {
    const db = loadDemoDatabase();
    const user = requireDemoUser(db);
    requireAdminRole(user);
    return db.schemes;
  },

  createScheme(payload: {
    slug: string;
    title: string;
    titleHi?: string | null;
    titleMr?: string | null;
    authority: string;
    authorityLevel: AuthorityLevel;
    stateCode?: string | null;
    category: SchemeCategory;
    description: string;
    benefitsSummary: string;
    applicationProcess: string;
    officialSourceUrl: string;
    requiredDocumentCategories: string[];
    eligibilityRules: Record<string, unknown>[];
    isVerified?: boolean;
    sourceType?: SchemeSourceType;
    isActive?: boolean;
  }): GovernmentScheme {
    if (!payload.slug?.trim() || !payload.title?.trim()) {
      throw new DemoHttpError(422, "VALIDATION_ERROR", "Scheme slug and title are required.");
    }
    return updateDemoDatabase((db) => {
      const user = requireDemoUser(db);
      requireAdminRole(user);
      if (db.schemes.some((s) => s.slug === payload.slug.trim())) {
        throw new DemoHttpError(409, "CONFLICT", "A scheme with this slug already exists.");
      }
      const now = demoNowIso();
      const created: GovernmentScheme = {
        id: nextDemoId("scheme"),
        slug: payload.slug.trim().toLowerCase(),
        title: payload.title.trim(),
        titleHi: payload.titleHi ?? null,
        titleMr: payload.titleMr ?? null,
        authority: payload.authority,
        authorityLevel: payload.authorityLevel,
        stateCode: payload.stateCode ?? null,
        category: payload.category,
        description: payload.description,
        benefitsSummary: payload.benefitsSummary,
        applicationProcess: payload.applicationProcess,
        officialSourceUrl: payload.officialSourceUrl,
        requiredDocumentCategories: payload.requiredDocumentCategories ?? [],
        eligibilityRules: payload.eligibilityRules ?? [],
        ruleVersion: "2026.1-demo",
        isVerified: payload.isVerified ?? true,
        sourceType: payload.sourceType ?? "ADMIN_MANAGED",
        lastVerifiedAt: now,
        isActive: payload.isActive ?? true,
        isSaved: false,
        createdAt: now,
        updatedAt: now,
      };
      db.schemes.unshift(created);
      appendDemoAudit(
        db,
        user,
        "ADMIN_SCHEME_CREATED",
        "government_scheme",
        created.id,
        `Created scheme ${created.title}`
      );
      return created;
    });
  },

  updateScheme(
    schemeId: string,
    payload: Partial<Omit<GovernmentScheme, "id" | "createdAt" | "updatedAt">>
  ): GovernmentScheme {
    return updateDemoDatabase((db) => {
      const user = requireDemoUser(db);
      requireAdminRole(user);
      const scheme = db.schemes.find((s) => s.id === schemeId);
      if (!scheme) throw new DemoHttpError(404, "NOT_FOUND", "Scheme not found.");
      Object.assign(scheme, payload, { updatedAt: demoNowIso() });
      appendDemoAudit(
        db,
        user,
        "ADMIN_SCHEME_UPDATED",
        "government_scheme",
        scheme.id,
        `Updated scheme ${scheme.title}`
      );
      return scheme;
    });
  },

  listAuditLogs(limit = 50): AdminAuditLogItem[] {
    const db = loadDemoDatabase();
    const user = requireDemoUser(db);
    requireAdminRole(user);
    return db.auditLogs.slice(0, limit);
  },

  listActivityFeed(limit = 50): DemoActivityLogItem[] {
    const db = loadDemoDatabase();
    const user = requireDemoUser(db);
    requireAdminRole(user);
    return db.activityFeed.slice(0, limit);
  },
};
