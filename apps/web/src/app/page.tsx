import { cookies } from "next/headers";
import { LandingPage } from "@/components/marketing/landing-page";
import { DEMO_ROLE_COOKIE_NAME } from "@/demo/auth/demo-auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  let isAuthenticated = false;
  try {
    const cookieStore = await cookies();
    const demoRole = cookieStore.get(DEMO_ROLE_COOKIE_NAME)?.value;
    if (
      demoRole === "ELDER" ||
      demoRole === "FAMILY" ||
      demoRole === "CARETAKER" ||
      demoRole === "ADMIN"
    ) {
      isAuthenticated = true;
    } else {
      const supabase = await createSupabaseServerClient();
      const { data } = await supabase.auth.getUser();
      isAuthenticated = Boolean(data.user);
    }
  } catch {
    isAuthenticated = false;
  }

  return <LandingPage isAuthenticated={isAuthenticated} />;
}
