import type {
  ApiEnvelope,
  ElderProfile,
  PaginatedItems,
  Permission,
  ProfileRole,
  ProfileSummary,
} from "@careos-saathi/shared-types";
import { getActiveDemoUser } from "@/demo/auth/demo-auth";
import { demoNowIso, nextDemoId } from "@/demo/data/seed-helpers";
import type { DemoDatabaseState } from "@/demo/types/demo-types";

export class DemoHttpError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "DemoHttpError";
    this.status = status;
    this.code = code;
  }
}

export function wrapDemoEnvelope<T>(data: T): ApiEnvelope<T> {
  return {
    status: "success",
    data,
    meta: {
      version: "1.0.0-demo",
      environment: "demo",
      timestamp: demoNowIso(),
    },
  };
}

export function paginateDemoItems<T>(items: T[]): PaginatedItems<T> {
  return {
    items,
    total: items.length,
    limit: Math.max(items.length, 50),
    offset: 0,
  };
}

export function requireDemoUser(db: DemoDatabaseState): ProfileSummary {
  const active = getActiveDemoUser();
  if (!active) {
    throw new DemoHttpError(401, "UNAUTHORIZED", "Demo session is not active.");
  }
  const profile = db.users.find((user) => user.id === active.id);
  if (!profile) {
    throw new DemoHttpError(401, "UNAUTHORIZED", "Demo user record not found.");
  }
  return profile;
}

export function requireAdminRole(user: ProfileSummary): void {
  if (!user.roles.includes("ADMIN")) {
    throw new DemoHttpError(403, "FORBIDDEN", "Administrator role required for this action.");
  }
}

export interface ResolvedElderAccess {
  accessRole: ProfileRole;
  permissionLevel: string;
  permissions: Permission[];
}

export function resolveElderAccess(
  db: DemoDatabaseState,
  user: ProfileSummary,
  elder: ElderProfile
): ResolvedElderAccess | null {
  if (elder.userId === user.id || elder.createdByUserId === user.id) {
    return {
      accessRole: user.roles.includes("FAMILY") && elder.userId !== user.id ? "FAMILY" : "ELDER",
      permissionLevel: "OWNER",
      permissions: [
        "VIEW_PROFILE",
        "EDIT_PROFILE",
        "MANAGE_FAMILY",
        "VIEW_CARE",
        "MANAGE_CARE",
        "VIEW_DOCUMENTS",
        "MANAGE_DOCUMENTS",
        "MANAGE_APPLICATIONS",
      ],
    };
  }

  const membership = db.familyMemberships.find(
    (m) => m.elderId === elder.id && m.familyUserId === user.id && m.status === "ACTIVE"
  );
  if (membership) {
    const perms: Permission[] = ["VIEW_PROFILE", "VIEW_CARE", "VIEW_DOCUMENTS"];
    if (membership.permissionLevel === "FULL_GUARDIAN") {
      perms.push(
        "EDIT_PROFILE",
        "MANAGE_FAMILY",
        "MANAGE_CARE",
        "MANAGE_DOCUMENTS",
        "MANAGE_APPLICATIONS"
      );
    } else if (membership.permissionLevel === "CARE_MANAGER") {
      perms.push("MANAGE_CARE", "MANAGE_DOCUMENTS", "MANAGE_APPLICATIONS");
    }
    return {
      accessRole: "FAMILY",
      permissionLevel: membership.permissionLevel,
      permissions: perms,
    };
  }

  const assignment = db.caretakerAssignments.find(
    (a) => a.elderId === elder.id && a.caretakerUserId === user.id && a.status === "ACTIVE"
  );
  if (assignment) {
    const perms: Permission[] = ["VIEW_PROFILE", "VIEW_CARE"];
    if (assignment.permissionLevel === "CARE_ASSISTANT") {
      perms.push("MANAGE_CARE", "VIEW_DOCUMENTS");
    }
    return {
      accessRole: "CARETAKER",
      permissionLevel: assignment.permissionLevel,
      permissions: perms,
    };
  }

  if (user.roles.includes("ADMIN")) {
    return {
      accessRole: "ADMIN",
      permissionLevel: "ADMIN",
      permissions: ["VIEW_PROFILE", "VIEW_CARE", "VIEW_DOCUMENTS", "MANAGE_APPLICATIONS"],
    };
  }

  return null;
}

export function attachElderPermissions(
  db: DemoDatabaseState,
  user: ProfileSummary,
  elder: ElderProfile
): ElderProfile | null {
  const access = resolveElderAccess(db, user, elder);
  if (!access) return null;
  const assignableRole = access.accessRole === "ADMIN" ? "FAMILY" : access.accessRole;
  return {
    ...elder,
    accessRole: assignableRole,
    permissionLevel: access.permissionLevel,
    permissions: access.permissions,
  };
}

export function requireElderAccess(
  db: DemoDatabaseState,
  user: ProfileSummary,
  elderId: string,
  requiredPermission?: Permission
): { elder: ElderProfile; access: ResolvedElderAccess } {
  const elder = db.elders.find((item) => item.id === elderId);
  if (!elder) {
    throw new DemoHttpError(404, "NOT_FOUND", "Elder profile not found.");
  }
  const access = resolveElderAccess(db, user, elder);
  if (!access) {
    throw new DemoHttpError(
      403,
      "FORBIDDEN",
      "You do not have an active relationship to access this elder's records."
    );
  }
  if (requiredPermission && !access.permissions.includes(requiredPermission)) {
    throw new DemoHttpError(
      403,
      "FORBIDDEN",
      `Missing permission '${requiredPermission}' for this elder profile.`
    );
  }
  const assignableRole = access.accessRole === "ADMIN" ? "FAMILY" : access.accessRole;
  return {
    elder: {
      ...elder,
      accessRole: assignableRole,
      permissionLevel: access.permissionLevel,
      permissions: access.permissions,
    },
    access,
  };
}

export function appendDemoAudit(
  db: DemoDatabaseState,
  actor: ProfileSummary,
  action: string,
  resourceType: string,
  resourceId: string | null,
  summary: string
): void {
  const timestamp = demoNowIso();
  db.auditLogs.unshift({
    id: nextDemoId("audit"),
    actorUserId: actor.id,
    action,
    resourceType,
    resourceId,
    createdAt: timestamp,
  });
  db.activityFeed.unshift({
    id: nextDemoId("act"),
    actorUserId: actor.id,
    actorName: actor.fullName,
    action,
    resourceType,
    resourceId,
    summary,
    createdAt: timestamp,
  });
}
