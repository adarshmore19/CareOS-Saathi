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
          <h1>Privacy Policy</h1>
          <p className="text-base text-[#495858]">
            CareOS Saathi minimizes personal data collection. We store account identity fields,
            elder care profiles, relationship permissions, consent records, care schedules, uploaded
            documents, and non-PHI security audit metadata strictly under authorized access rules.
          </p>
          <ul className="list-disc space-y-2 pl-6 text-base text-[#1c2526]">
            <li>
              Access to an elder profile, care logs, and documents requires active ownership,
              authorized family membership, or an active caretaker assignment.
            </li>
            <li>
              Revoking a relationship or consent record terminates associated access immediately via
              backend checks and PostgreSQL Row Level Security.
            </li>
            <li>
              Uploaded documents reside in private buckets (`elder-documents`) and OCR extraction
              requires manual user review before confirmation.
            </li>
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
