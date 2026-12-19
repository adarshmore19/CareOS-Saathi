import { demoAdminService, demoVoiceService } from "@/demo/services/admin-voice-service";
import { demoApplicationService } from "@/demo/services/application-service";
import { demoAppointmentService } from "@/demo/services/appointment-service";
import { DemoHttpError, paginateDemoItems, wrapDemoEnvelope } from "@/demo/services/access";
import { demoCareTaskService } from "@/demo/services/care-task-service";
import { demoDocumentService } from "@/demo/services/document-service";
import { demoElderService } from "@/demo/services/elder-service";
import { demoEligibilityService } from "@/demo/services/eligibility-service";
import { demoMedicationService } from "@/demo/services/medication-service";
import { demoNotificationService } from "@/demo/services/notification-service";
import { demoSchemeService } from "@/demo/services/scheme-service";

function parseUrl(path: string): { pathname: string; searchParams: URLSearchParams } {
  const url = new URL(path, "http://demo.careos.local");
  return {
    pathname: url.pathname.replace(/\/+$/, "") || "/",
    searchParams: url.searchParams,
  };
}

function captureOne(target: string, re: RegExp): string | null {
  const m = target.match(re);
  return m?.[1] ?? null;
}

function captureTwo(target: string, re: RegExp): [string, string] | null {
  const m = target.match(re);
  if (!m || m[1] === undefined || m[2] === undefined) return null;
  return [m[1], m[2]];
}

function resolveDefaultElderId(): string {
  const elders = demoElderService.listElders();
  const first = elders[0];
  if (!first) {
    throw new DemoHttpError(404, "NO_ELDER_FOUND", "No accessible elder profile found.");
  }
  return first.id;
}

export async function dispatchDemoApiRequest(
  method: string,
  path: string,
  body?: unknown
): Promise<unknown> {
  const upperMethod = method.toUpperCase();
  const { pathname, searchParams } = parseUrl(path);
  const payload = (body ?? {}) as Record<string, unknown>;

  if (upperMethod === "GET" && pathname === "/health") {
    return wrapDemoEnvelope({
      service: "careos-saathi-demo-simulator",
      healthy: true,
    });
  }
  if (upperMethod === "GET" && pathname === "/health/ready") {
    return wrapDemoEnvelope({
      service: "careos-saathi-demo-simulator",
      ready: true,
      dependencies: {
        database: { status: "ok", latencyMs: 1 },
        redis: { status: "ok", latencyMs: 1 },
      },
    });
  }
  if (upperMethod === "GET" && pathname === "/api/v1") {
    return wrapDemoEnvelope({
      name: "CareOS Saathi Demo API",
      version: "1.0.0-demo",
      environment: "demo",
      supportedLanguages: ["en", "hi", "mr"],
      domains: ["identity", "care", "documents", "schemes", "applications", "voice", "admin"],
    });
  }

  // Convenience shorthands for direct demoApi callers
  if (pathname === "/medications") {
    const elderId = resolveDefaultElderId();
    if (upperMethod === "GET") {
      return wrapDemoEnvelope(paginateDemoItems(demoMedicationService.listMedications(elderId)));
    }
    if (upperMethod === "POST") {
      return wrapDemoEnvelope(
        demoMedicationService.createMedication(elderId, {
          name: String(payload.name ?? ""),
          dosage: String(payload.dosage ?? ""),
          dosageUnit: payload.dosageUnit ? String(payload.dosageUnit) : null,
          instructions: payload.instructions ? String(payload.instructions) : null,
          prescribedBy: payload.prescribedBy ? String(payload.prescribedBy) : null,
          startDate: String(payload.startDate ?? new Date().toISOString().slice(0, 10)),
          endDate: payload.endDate ? String(payload.endDate) : null,
        })
      );
    }
  }
  if (pathname === "/appointments" && upperMethod === "GET") {
    return wrapDemoEnvelope(
      paginateDemoItems(demoAppointmentService.listAppointments(resolveDefaultElderId()))
    );
  }
  if (pathname === "/care-tasks" && upperMethod === "GET") {
    return wrapDemoEnvelope(
      paginateDemoItems(demoCareTaskService.listCareTasks(resolveDefaultElderId()))
    );
  }

  // Profiles & Onboarding
  if (pathname === "/api/v1/profiles/me") {
    if (upperMethod === "GET") return wrapDemoEnvelope(demoElderService.getMyProfile());
    if (upperMethod === "PATCH") {
      return wrapDemoEnvelope(
        demoElderService.updateMyProfile(
          payload as Parameters<typeof demoElderService.updateMyProfile>[0]
        )
      );
    }
  }
  if (pathname === "/api/v1/auth/onboarding" && upperMethod === "POST") {
    return wrapDemoEnvelope(
      demoElderService.completeOnboarding(
        payload as Parameters<typeof demoElderService.completeOnboarding>[0]
      )
    );
  }

  // Invitations & family memberships
  if (pathname === "/api/v1/invitations/accept" && upperMethod === "POST") {
    return wrapDemoEnvelope(demoElderService.acceptInvitation(String(payload.token ?? "")));
  }
  const revokeInvId = captureOne(pathname, /^\/api\/v1\/invitations\/([^/]+)\/revoke$/);
  if (revokeInvId && upperMethod === "POST") {
    return wrapDemoEnvelope(demoElderService.revokeInvitation(revokeInvId));
  }
  if (pathname === "/api/v1/family-requests" && upperMethod === "POST") {
    return wrapDemoEnvelope(
      demoElderService.requestFamilyConnection({
        elderEmail: String(payload.elderEmail ?? ""),
        relationship: String(payload.relationship ?? ""),
      })
    );
  }
  const approveFmId = captureOne(pathname, /^\/api\/v1\/family-memberships\/([^/]+)\/approve$/);
  if (approveFmId && upperMethod === "POST") {
    return wrapDemoEnvelope(
      demoElderService.approveFamilyMembership(
        approveFmId,
        String(payload.permissionLevel ?? "VIEW_ONLY")
      )
    );
  }
  const revokeFmId = captureOne(pathname, /^\/api\/v1\/family-memberships\/([^/]+)\/revoke$/);
  if (revokeFmId && upperMethod === "POST") {
    return wrapDemoEnvelope(demoElderService.revokeFamilyMembership(revokeFmId));
  }
  const revokeCaId = captureOne(pathname, /^\/api\/v1\/caretaker-assignments\/([^/]+)\/revoke$/);
  if (revokeCaId && upperMethod === "POST") {
    return wrapDemoEnvelope(demoElderService.revokeCaretakerAssignment(revokeCaId));
  }

  // Elder collection
  if (pathname === "/api/v1/elders") {
    if (upperMethod === "GET") return wrapDemoEnvelope(demoElderService.listElders());
    if (upperMethod === "POST") {
      return wrapDemoEnvelope(
        demoElderService.createElder(payload as Parameters<typeof demoElderService.createElder>[0])
      );
    }
  }

  // Elder-scoped routes
  const elderMatch = pathname.match(/^\/api\/v1\/elders\/([^/]+)(\/.*)?$/);
  if (elderMatch?.[1]) {
    const elderId = elderMatch[1];
    const sub = elderMatch[2] ?? "";

    if (sub === "") {
      if (upperMethod === "GET") return wrapDemoEnvelope(demoElderService.getElder(elderId));
      if (upperMethod === "PATCH") {
        return wrapDemoEnvelope(demoElderService.updateElder(elderId, payload));
      }
    }
    if (sub === "/relationships" && upperMethod === "GET") {
      return wrapDemoEnvelope(demoElderService.getRelationships(elderId));
    }
    if (sub === "/invitations" && upperMethod === "POST") {
      return wrapDemoEnvelope(
        demoElderService.createInvitation(elderId, {
          inviteeEmail: String(payload.inviteeEmail ?? ""),
          intendedRole:
            ((payload.intendedRole ?? payload.targetRole) as "FAMILY" | "CARETAKER") ?? "FAMILY",
          relationship: payload.relationship ? String(payload.relationship) : null,
          permissionLevel: String(payload.permissionLevel ?? "VIEW_ONLY"),
        })
      );
    }
    if (sub === "/consents") {
      if (upperMethod === "GET") return wrapDemoEnvelope(demoElderService.listConsents(elderId));
      if (upperMethod === "POST") {
        return wrapDemoEnvelope(
          demoElderService.grantConsent(elderId, {
            consentType: String(payload.consentType ?? "CARE_COORDINATION"),
          })
        );
      }
    }
    const consentRevokeId = captureOne(sub, /^\/consents\/([^/]+)\/revoke$/);
    if (consentRevokeId && upperMethod === "POST") {
      return wrapDemoEnvelope(demoElderService.revokeConsent(elderId, consentRevokeId));
    }

    // Care overview & reminders
    if (sub === "/care-overview" && upperMethod === "GET") {
      return wrapDemoEnvelope(demoNotificationService.getCareOverview(elderId));
    }
    if (sub === "/reminders" && upperMethod === "GET") {
      return wrapDemoEnvelope(paginateDemoItems(demoNotificationService.listReminders(elderId)));
    }
    if (sub === "/reminders/sync" && upperMethod === "POST") {
      return wrapDemoEnvelope(demoNotificationService.syncReminders(elderId));
    }

    // Medications & Schedules & Logs
    if (sub === "/medications") {
      if (upperMethod === "GET") {
        const status = searchParams.get("status") as
          | Parameters<typeof demoMedicationService.listMedications>[1]
          | undefined;
        return wrapDemoEnvelope(
          paginateDemoItems(demoMedicationService.listMedications(elderId, status))
        );
      }
      if (upperMethod === "POST") {
        return wrapDemoEnvelope(
          demoMedicationService.createMedication(
            elderId,
            payload as Parameters<typeof demoMedicationService.createMedication>[1]
          )
        );
      }
    }
    const medId = captureOne(sub, /^\/medications\/([^/]+)$/);
    if (medId) {
      if (upperMethod === "PATCH" || upperMethod === "PUT") {
        return wrapDemoEnvelope(demoMedicationService.updateMedication(elderId, medId, payload));
      }
      if (upperMethod === "DELETE") {
        return wrapDemoEnvelope(demoMedicationService.deleteMedication(elderId, medId));
      }
    }
    const medAction = captureTwo(sub, /^\/medications\/([^/]+)\/(pause|resume)$/);
    if (medAction && upperMethod === "POST") {
      return wrapDemoEnvelope(
        demoMedicationService.setMedicationStatus(
          elderId,
          medAction[0],
          medAction[1] === "pause" ? "PAUSED" : "ACTIVE"
        )
      );
    }

    if (sub === "/medication-schedules") {
      if (upperMethod === "GET") {
        return wrapDemoEnvelope(paginateDemoItems(demoMedicationService.listSchedules(elderId)));
      }
      if (upperMethod === "POST") {
        return wrapDemoEnvelope(
          demoMedicationService.createSchedule(
            elderId,
            payload as Parameters<typeof demoMedicationService.createSchedule>[1]
          )
        );
      }
    }
    const schedDeactivateId = captureOne(sub, /^\/medication-schedules\/([^/]+)\/deactivate$/);
    if (schedDeactivateId && upperMethod === "POST") {
      return wrapDemoEnvelope(demoMedicationService.deactivateSchedule(elderId, schedDeactivateId));
    }

    if (sub === "/medication-logs") {
      if (upperMethod === "GET") {
        return wrapDemoEnvelope(
          paginateDemoItems(demoMedicationService.listMedicationLogs(elderId))
        );
      }
      if (upperMethod === "POST") {
        return wrapDemoEnvelope(
          demoMedicationService.recordMedicationLog(
            elderId,
            payload as Parameters<typeof demoMedicationService.recordMedicationLog>[1]
          )
        );
      }
    }
    const logId = captureOne(sub, /^\/medication-logs\/([^/]+)$/);
    if (logId && (upperMethod === "PATCH" || upperMethod === "PUT")) {
      return wrapDemoEnvelope(demoMedicationService.updateMedicationLog(elderId, logId, payload));
    }

    // Appointments
    if (sub === "/appointments") {
      if (upperMethod === "GET") {
        return wrapDemoEnvelope(
          paginateDemoItems(demoAppointmentService.listAppointments(elderId))
        );
      }
      if (upperMethod === "POST") {
        return wrapDemoEnvelope(
          demoAppointmentService.createAppointment(
            elderId,
            payload as Parameters<typeof demoAppointmentService.createAppointment>[1]
          )
        );
      }
    }
    const apptId = captureOne(sub, /^\/appointments\/([^/]+)$/);
    if (apptId && (upperMethod === "PATCH" || upperMethod === "PUT")) {
      return wrapDemoEnvelope(demoAppointmentService.updateAppointment(elderId, apptId, payload));
    }
    const apptAction = captureTwo(sub, /^\/appointments\/([^/]+)\/(cancel|complete)$/);
    if (apptAction && upperMethod === "POST") {
      return wrapDemoEnvelope(
        demoAppointmentService.updateAppointment(elderId, apptAction[0], {
          status: apptAction[1] === "cancel" ? "CANCELLED" : "COMPLETED",
        })
      );
    }

    // Followups
    if (sub === "/followups") {
      if (upperMethod === "GET") {
        return wrapDemoEnvelope(paginateDemoItems(demoAppointmentService.listFollowups(elderId)));
      }
      if (upperMethod === "POST") {
        return wrapDemoEnvelope(
          demoAppointmentService.createFollowup(
            elderId,
            payload as Parameters<typeof demoAppointmentService.createFollowup>[1]
          )
        );
      }
    }
    const fuAction = captureTwo(sub, /^\/followups\/([^/]+)\/(complete|cancel)$/);
    if (fuAction && upperMethod === "POST") {
      return wrapDemoEnvelope(
        demoAppointmentService.setFollowupStatus(
          elderId,
          fuAction[0],
          fuAction[1] === "complete" ? "COMPLETED" : "CANCELLED"
        )
      );
    }

    // Care tasks & Care notes
    if (sub === "/care-tasks") {
      if (upperMethod === "GET") {
        return wrapDemoEnvelope(paginateDemoItems(demoCareTaskService.listCareTasks(elderId)));
      }
      if (upperMethod === "POST") {
        return wrapDemoEnvelope(
          demoCareTaskService.createCareTask(
            elderId,
            payload as Parameters<typeof demoCareTaskService.createCareTask>[1]
          )
        );
      }
    }
    const deleteTaskId = captureOne(sub, /^\/care-tasks\/([^/]+)$/);
    if (deleteTaskId && upperMethod === "DELETE") {
      return wrapDemoEnvelope(demoCareTaskService.deleteCareTask(elderId, deleteTaskId));
    }
    const assignTaskId = captureOne(sub, /^\/care-tasks\/([^/]+)\/assign$/);
    if (assignTaskId && upperMethod === "POST") {
      return wrapDemoEnvelope(
        demoCareTaskService.assignCareTask(
          elderId,
          assignTaskId,
          (payload.assignedToUserId as string | null | undefined) ?? null
        )
      );
    }
    const statusTaskId = captureOne(sub, /^\/care-tasks\/([^/]+)\/status$/);
    if (statusTaskId && upperMethod === "POST") {
      return wrapDemoEnvelope(
        demoCareTaskService.changeStatus(
          elderId,
          statusTaskId,
          payload.status as Parameters<typeof demoCareTaskService.changeStatus>[2]
        )
      );
    }
    const completeTaskId = captureOne(sub, /^\/care-tasks\/([^/]+)\/complete$/);
    if (completeTaskId && upperMethod === "POST") {
      return wrapDemoEnvelope(
        demoCareTaskService.changeStatus(elderId, completeTaskId, "COMPLETED")
      );
    }
    if (sub === "/care-notes") {
      if (upperMethod === "GET")
        return wrapDemoEnvelope(demoCareTaskService.listCareNotes(elderId));
      if (upperMethod === "POST") {
        return wrapDemoEnvelope(
          demoCareTaskService.addCareNote(elderId, String(payload.content ?? ""))
        );
      }
    }

    // Documents
    if (sub === "/documents" && upperMethod === "GET") {
      const expStr = searchParams.get("expiring_within_days");
      return wrapDemoEnvelope(
        demoDocumentService.listDocuments(elderId, {
          category: searchParams.get("category") ?? undefined,
          q: searchParams.get("q") ?? undefined,
          expiringWithinDays: expStr ? Number(expStr) : undefined,
          includeArchived: searchParams.get("include_archived") === "true",
        })
      );
    }
    const docId = captureOne(sub, /^\/documents\/([^/]+)$/);
    if (docId) {
      if (upperMethod === "GET") {
        return wrapDemoEnvelope(demoDocumentService.getDocument(elderId, docId));
      }
      if (upperMethod === "PATCH") {
        return wrapDemoEnvelope(demoDocumentService.updateMetadata(elderId, docId, payload));
      }
      if (upperMethod === "DELETE") {
        return wrapDemoEnvelope(demoDocumentService.deleteDocument(elderId, docId));
      }
    }
    const docOcrId = captureOne(sub, /^\/documents\/([^/]+)\/ocr$/);
    if (docOcrId && upperMethod === "POST") {
      return wrapDemoEnvelope(demoDocumentService.rerunOcr(elderId, docOcrId));
    }
    const docVerifyId = captureOne(sub, /^\/documents\/([^/]+)\/verify-fields$/);
    if (docVerifyId && upperMethod === "PATCH") {
      return wrapDemoEnvelope(
        demoDocumentService.verifyFields(
          elderId,
          docVerifyId,
          payload as Parameters<typeof demoDocumentService.verifyFields>[2]
        )
      );
    }

    // Eligibility & Applications
    const evalSchemeId = captureOne(sub, /^\/schemes\/([^/]+)\/evaluate$/);
    if (evalSchemeId && upperMethod === "POST") {
      return wrapDemoEnvelope(demoEligibilityService.evaluate(elderId, evalSchemeId, payload));
    }
    if (sub === "/eligibility-evaluations" && upperMethod === "GET") {
      return wrapDemoEnvelope(
        demoEligibilityService.listEvaluations(elderId, searchParams.get("scheme_id") ?? undefined)
      );
    }

    if (sub === "/applications") {
      if (upperMethod === "GET") {
        return wrapDemoEnvelope(demoApplicationService.listApplications(elderId));
      }
      if (upperMethod === "POST") {
        return wrapDemoEnvelope(
          demoApplicationService.createApplication(
            elderId,
            payload as Parameters<typeof demoApplicationService.createApplication>[1]
          )
        );
      }
    }
    const appId = captureOne(sub, /^\/applications\/([^/]+)$/);
    if (appId && (upperMethod === "PATCH" || upperMethod === "PUT")) {
      return wrapDemoEnvelope(demoApplicationService.updateApplication(elderId, appId, payload));
    }
    const attachAppId = captureOne(sub, /^\/applications\/([^/]+)\/documents$/);
    if (attachAppId && upperMethod === "POST") {
      return wrapDemoEnvelope(
        demoApplicationService.attachDocument(
          elderId,
          attachAppId,
          payload as Parameters<typeof demoApplicationService.attachDocument>[2]
        )
      );
    }
  }

  // Schemes
  if (pathname === "/api/v1/schemes" && upperMethod === "GET") {
    return wrapDemoEnvelope(
      demoSchemeService.listSchemes({
        category: searchParams.get("category") ?? undefined,
        authorityLevel: searchParams.get("authority_level") ?? undefined,
        stateCode: searchParams.get("state_code") ?? undefined,
        q: searchParams.get("q") ?? undefined,
      })
    );
  }
  if (pathname === "/api/v1/schemes/saved" && upperMethod === "GET") {
    return wrapDemoEnvelope(demoSchemeService.listSavedSchemes());
  }
  if (pathname === "/api/v1/schemes/compare" && upperMethod === "GET") {
    return wrapDemoEnvelope(demoSchemeService.compareSchemes(searchParams.getAll("ids")));
  }
  const saveSchemeId = captureOne(pathname, /^\/api\/v1\/schemes\/([^/]+)\/save$/);
  if (saveSchemeId) {
    if (upperMethod === "POST") {
      return wrapDemoEnvelope(demoSchemeService.saveScheme(saveSchemeId, payload));
    }
    if (upperMethod === "DELETE") {
      return wrapDemoEnvelope(demoSchemeService.unsaveScheme(saveSchemeId));
    }
  }
  const getSchemeId = captureOne(pathname, /^\/api\/v1\/schemes\/([^/]+)$/);
  if (getSchemeId && upperMethod === "GET") {
    return wrapDemoEnvelope(demoSchemeService.getScheme(getSchemeId));
  }

  // Notifications
  if (pathname === "/api/v1/notifications" && upperMethod === "GET") {
    const unreadOnly = searchParams.get("unread_only") === "true";
    return wrapDemoEnvelope(
      paginateDemoItems(demoNotificationService.listNotifications(unreadOnly))
    );
  }
  if (pathname === "/api/v1/notifications/unread-count" && upperMethod === "GET") {
    return wrapDemoEnvelope(demoNotificationService.getUnreadCount());
  }
  if (pathname === "/api/v1/notifications/read-all" && upperMethod === "POST") {
    return wrapDemoEnvelope(demoNotificationService.markAllRead());
  }
  const readNotifId = captureOne(pathname, /^\/api\/v1\/notifications\/([^/]+)\/read$/);
  if (readNotifId && upperMethod === "POST") {
    return wrapDemoEnvelope(demoNotificationService.markRead(readNotifId));
  }
  if (pathname === "/api/v1/notifications/preferences") {
    if (upperMethod === "GET") return wrapDemoEnvelope(demoNotificationService.getPreferences());
    if (upperMethod === "PATCH") {
      return wrapDemoEnvelope(demoNotificationService.updatePreferences(payload));
    }
  }

  // Voice
  if (pathname === "/api/v1/voice/capabilities" && upperMethod === "GET") {
    return wrapDemoEnvelope(demoVoiceService.getCapabilities());
  }
  if (pathname === "/api/v1/voice/interpret" && upperMethod === "POST") {
    return wrapDemoEnvelope(
      demoVoiceService.interpret(payload as Parameters<typeof demoVoiceService.interpret>[0])
    );
  }

  // Admin
  if (pathname === "/api/v1/admin/overview" && upperMethod === "GET") {
    return wrapDemoEnvelope(demoAdminService.getOverview());
  }
  if (pathname === "/api/v1/admin/analytics" && upperMethod === "GET") {
    return wrapDemoEnvelope(demoAdminService.getAnalytics());
  }
  if (pathname === "/api/v1/admin/users" && upperMethod === "GET") {
    return wrapDemoEnvelope(demoAdminService.listUsers());
  }
  if (pathname === "/api/v1/admin/elders" && upperMethod === "GET") {
    return wrapDemoEnvelope(demoAdminService.listAllElders());
  }
  if (pathname === "/api/v1/admin/documents" && upperMethod === "GET") {
    return wrapDemoEnvelope(demoAdminService.listAllDocuments());
  }
  if (pathname === "/api/v1/admin/applications" && upperMethod === "GET") {
    return wrapDemoEnvelope(demoAdminService.listAllApplications());
  }
  const reviewAppId = captureOne(pathname, /^\/api\/v1\/admin\/applications\/([^/]+)$/);
  if (reviewAppId && upperMethod === "PATCH") {
    return wrapDemoEnvelope(
      demoAdminService.reviewApplication(
        reviewAppId,
        payload as Parameters<typeof demoAdminService.reviewApplication>[1]
      )
    );
  }
  if (pathname === "/api/v1/admin/notifications" && upperMethod === "GET") {
    return wrapDemoEnvelope(demoAdminService.listAllNotifications());
  }
  if (pathname === "/api/v1/admin/schemes") {
    if (upperMethod === "GET") return wrapDemoEnvelope(demoAdminService.listSchemes());
    if (upperMethod === "POST") {
      return wrapDemoEnvelope(
        demoAdminService.createScheme(
          payload as Parameters<typeof demoAdminService.createScheme>[0]
        )
      );
    }
  }
  const patchSchemeId = captureOne(pathname, /^\/api\/v1\/admin\/schemes\/([^/]+)$/);
  if (patchSchemeId && upperMethod === "PATCH") {
    return wrapDemoEnvelope(demoAdminService.updateScheme(patchSchemeId, payload));
  }
  if (pathname === "/api/v1/admin/audit-logs" && upperMethod === "GET") {
    const limit = Number(searchParams.get("limit") ?? 50);
    return wrapDemoEnvelope(demoAdminService.listAuditLogs(limit));
  }
  if (pathname === "/api/v1/admin/activity" && upperMethod === "GET") {
    const limit = Number(searchParams.get("limit") ?? 50);
    return wrapDemoEnvelope(demoAdminService.listActivityFeed(limit));
  }

  throw new DemoHttpError(
    404,
    "NOT_FOUND",
    `Simulated endpoint not found: ${upperMethod} ${pathname}`
  );
}

export async function dispatchDemoUploadRequest(
  path: string,
  formData: FormData
): Promise<unknown> {
  const { pathname } = parseUrl(path);
  const elderId = captureOne(pathname, /^\/api\/v1\/elders\/([^/]+)\/documents$/);
  if (elderId) {
    const doc = await demoDocumentService.uploadDocument(elderId, formData);
    return wrapDemoEnvelope(doc);
  }
  throw new DemoHttpError(404, "NOT_FOUND", `Simulated upload route not found: ${pathname}`);
}

export function dispatchDemoBlobRequest(path: string): { blob: Blob; mimeType: string } {
  const { pathname } = parseUrl(path);
  const ids = captureTwo(pathname, /^\/api\/v1\/elders\/([^/]+)\/documents\/([^/]+)\/content$/);
  if (ids) {
    return demoDocumentService.getDocumentBlob(ids[0], ids[1]);
  }
  throw new DemoHttpError(
    404,
    "NOT_FOUND",
    `Simulated document content route not found: ${pathname}`
  );
}
