import { findDemoUser, getDemoUserByRole } from "@/demo/auth/demo-users";
import type { ApplicationMode, DemoRole, DemoSession, DemoUser } from "@/demo/types/demo-types";

export const DEMO_SESSION_STORAGE_KEY = "careos_saathi_demo_session_v1";
export const DEMO_ROLE_COOKIE_NAME = "careos_demo_role";
export const DEMO_ACCESS_TOKEN = "__careos_demo_local_session__";
export const DEMO_SESSION_CHANGE_EVENT = "careos:demo-session-change";

const VALID_ROLES = new Set<DemoRole>(["ELDER", "FAMILY", "CARETAKER", "ADMIN"]);

// In-memory fallback so unit tests or non-browser contexts without sessionStorage still function cleanly.
let memoryDemoSession: DemoSession | null = null;

function isValidDemoRole(value: string | null | undefined): value is DemoRole {
  return Boolean(value && VALID_ROLES.has(value as DemoRole));
}

function readCookieRole(): DemoRole | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(/(?:^|;\s*)careos_demo_role=(ELDER|FAMILY|CARETAKER|ADMIN)/);
  const role = match?.[1];
  return isValidDemoRole(role) ? role : null;
}

function writeDemoCookie(role: DemoRole | null): void {
  if (typeof document === "undefined") return;
  if (role) {
    document.cookie = `${DEMO_ROLE_COOKIE_NAME}=${role}; path=/; max-age=86400; SameSite=Lax`;
  } else {
    document.cookie = `${DEMO_ROLE_COOKIE_NAME}=; path=/; max-age=0; SameSite=Lax`;
  }
}

function emitDemoSessionChange(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(DEMO_SESSION_CHANGE_EVENT));
  }
}

export function getDemoSession(): DemoSession | null {
  if (typeof window !== "undefined") {
    try {
      const raw = window.sessionStorage?.getItem(DEMO_SESSION_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<DemoSession>;
        if (parsed.mode === "demo" && parsed.userId && isValidDemoRole(parsed.role)) {
          return parsed as DemoSession;
        }
      }
    } catch {
      // Fall through to cookie / in-memory recovery.
    }
    const cookieRole = readCookieRole();
    if (cookieRole) {
      const recoveredUser = getDemoUserByRole(cookieRole);
      const recovered: DemoSession = {
        userId: recoveredUser.id,
        role: recoveredUser.role,
        mode: "demo",
        enteredAt: new Date().toISOString(),
      };
      persistSession(recovered);
      return recovered;
    }
  }
  return memoryDemoSession;
}

function persistSession(session: DemoSession | null): void {
  memoryDemoSession = session;
  if (typeof window !== "undefined") {
    try {
      if (session) {
        window.sessionStorage?.setItem(DEMO_SESSION_STORAGE_KEY, JSON.stringify(session));
      } else {
        window.sessionStorage?.removeItem(DEMO_SESSION_STORAGE_KEY);
      }
    } catch {
      // Ignore storage quota errors in constrained environments.
    }
    writeDemoCookie(session ? session.role : null);
  }
}

export function getApplicationMode(): ApplicationMode {
  return getDemoSession() ? "demo" : "production";
}

export function isDemoModeActive(): boolean {
  return getDemoSession() !== null;
}

export function getActiveDemoUser(): DemoUser | null {
  const session = getDemoSession();
  if (!session) return null;
  return findDemoUser(session.userId);
}

export function enterDemoMode(roleOrUserId: DemoRole | string): DemoSession {
  const user = findDemoUser(roleOrUserId);
  const session: DemoSession = {
    userId: user.id,
    role: user.role,
    mode: "demo",
    enteredAt: new Date().toISOString(),
  };
  persistSession(session);
  emitDemoSessionChange();
  return session;
}

export function switchDemoAccount(roleOrUserId: DemoRole | string): DemoSession {
  return enterDemoMode(roleOrUserId);
}

export function exitDemoMode(): void {
  persistSession(null);
  emitDemoSessionChange();
}
