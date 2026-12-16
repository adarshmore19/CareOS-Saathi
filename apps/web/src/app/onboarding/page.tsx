import type { Metadata } from "next";
import { OnboardingWizard } from "@/components/onboarding/onboarding-wizard";

export const metadata: Metadata = { title: "Account Onboarding" };

export default function OnboardingPage() {
  return (
    <div className="min-h-screen bg-[#fffff0] text-[#1c2526]">
      <main id="main-content">
        <OnboardingWizard />
      </main>
    </div>
  );
}
