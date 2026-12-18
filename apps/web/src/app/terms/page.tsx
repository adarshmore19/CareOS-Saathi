import type { Metadata } from "next";
import Link from "next/link";
import { PublicFooter } from "@/components/marketing/public-footer";
import { PublicHeader } from "@/components/marketing/public-header";
import { NouveauCard } from "@/components/nouveau";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Terms of Service" };

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-[#fffff0] text-[#1c2526]">
      <PublicHeader />
      <main id="main-content" className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
        <NouveauCard ornate className="space-y-5 p-6 sm:p-8">
          <h1>Terms of Service</h1>
          <p className="text-base text-[#495858]">
            CareOS Saathi is an assistive coordination tool. It does not diagnose conditions,
            recommend dosages, or replace licensed medical advice, and final eligibility
            determinations for government benefits are made solely by the relevant government
            authorities.
          </p>
          <Button asChild variant="outline">
            <Link href="/">Return home</Link>
          </Button>
        </NouveauCard>
      </main>
      <PublicFooter />
    </div>
  );
}
