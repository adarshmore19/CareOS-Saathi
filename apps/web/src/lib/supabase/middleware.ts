import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { DEMO_ROLE_COOKIE_NAME } from "@/demo/auth/demo-auth";
import type { DemoRole } from "@/demo/types/demo-types";
import { clientEnv } from "@/lib/env";
import { isSafeRedirectPath } from "@/lib/navigation";

const PROTECTED_PREFIXES = [
  "/dashboard",
  "/onboarding",
  "/medications",
  "/my-care",
  "/family",
  "/documents",
  "/schemes",
  "/applications",
  "/voice",
  "/settings",
  "/profile",
  "/admin",
];
const AUTH_ONLY_PATHS = ["/login", "/register"];

const DEMO_DASHBOARD_BY_ROLE: Record<DemoRole, string> = {
  ELDER: "/dashboard/elder",
  FAMILY: "/dashboard/family",
  CARETAKER: "/dashboard/caretaker",
  ADMIN: "/admin",
};

export function parseDemoRole(raw: string | undefined): DemoRole | null {
  if (raw === "ELDER" || raw === "FAMILY" || raw === "CARETAKER" || raw === "ADMIN") {
    return raw;
  }
  return null;
}

export function resolveDemoRouteRedirect(pathname: string, demoRole: DemoRole): string | null {
  const defaultTarget = DEMO_DASHBOARD_BY_ROLE[demoRole];
  if ((pathname === "/admin" || pathname.startsWith("/admin/")) && demoRole !== "ADMIN") {
    return defaultTarget;
  }
  if (pathname.startsWith("/dashboard/elder") && demoRole !== "ELDER" && demoRole !== "ADMIN") {
    return defaultTarget;
  }
  if (pathname.startsWith("/dashboard/family") && demoRole !== "FAMILY" && demoRole !== "ADMIN") {
    return defaultTarget;
  }
  if (
    pathname.startsWith("/dashboard/caretaker") &&
    demoRole !== "CARETAKER" &&
    demoRole !== "ADMIN"
  ) {
    return defaultTarget;
  }
  return null;
}

export { isSafeRedirectPath };

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });
  const pathname = request.nextUrl.pathname;

  const demoRole = parseDemoRole(request.cookies.get(DEMO_ROLE_COOKIE_NAME)?.value);
  if (demoRole) {
    const redirectPath = resolveDemoRouteRedirect(pathname, demoRole);
    if (redirectPath) {
      const redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname = redirectPath;
      redirectUrl.search = "";
      return NextResponse.redirect(redirectUrl);
    }
    return supabaseResponse;
  }

  const supabase = createServerClient(
    clientEnv.NEXT_PUBLIC_SUPABASE_URL,
    clientEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  let user: { id: string } | null = null;
  try {
    const { data } = await supabase.auth.getUser();
    user = data.user ? { id: data.user.id } : null;
  } catch {
    user = null;
  }

  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
  const isAuthPage = AUTH_ONLY_PATHS.includes(pathname);

  if (isProtected && !user) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set("next", isSafeRedirectPath(pathname));
    return NextResponse.redirect(loginUrl);
  }

  if (isAuthPage && user) {
    const dashboardUrl = request.nextUrl.clone();
    dashboardUrl.pathname = "/dashboard";
    dashboardUrl.search = "";
    return NextResponse.redirect(dashboardUrl);
  }

  return supabaseResponse;
}
