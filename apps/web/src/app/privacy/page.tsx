import type { Metadata } from "next";
import Link from "next/link";
import { PublicFooter } from "@/components/marketing/public-footer";
import { PublicHeader } from "@/components/marketing/public-header";
import { NouveauCard } from "@/components/nouveau";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Privacy Policy" };

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-[#fffff0] text-[#1c2526]">
      <PublicHeader />
      <main id="main-content" className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
        <NouveauCard ornate className="space-y-5 p-6 sm:p-8">
          <h1>Privacy Policy (Phase 1 Foundation)</h1>
          <p className="text-base text-[#495858]">
            CareOS Saathi minimizes personal data collection. In Phase 1, we store only account
            identity fields, optional elder profile demographics, relationship permissions, consent
            records, and security audit metadata.
          </p>
          <ul className="list-disc space-y-2 pl-6 text-base text-[#1c2526]">
            <li>
              Access to an elder profile requires active ownership, family membership, or caretaker
              assignment.
            </li>
            <li>
              Revoking a relationship or consent record terminates associated access immediately.
            </li>
            <li>No medical prescriptions or identity documents are processed in Phase 1.</li>
          </ul>
          <Button asChild variant="outline">
            <Link href="/">Return home</Link>
          </Button>
        </NouveauCard>
      </main>
      <PublicFooter />
    </div>
  );
}
