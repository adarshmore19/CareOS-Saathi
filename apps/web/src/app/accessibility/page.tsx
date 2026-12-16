import type { Metadata } from "next";
import Link from "next/link";
import { PublicFooter } from "@/components/marketing/public-footer";
import { PublicHeader } from "@/components/marketing/public-header";
import { NouveauCard } from "@/components/nouveau";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Accessibility" };

export default function AccessibilityPage() {
  return (
    <div className="min-h-screen bg-[#fffff0] text-[#1c2526]">
      <PublicHeader />
      <main id="main-content" className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
        <NouveauCard ornate className="space-y-5 p-6 sm:p-8">
          <h1>Accessibility Statement</h1>
          <p className="text-base text-[#495858]">
            CareOS Saathi is designed against WCAG 2.2 AA practices for elders and caregivers,
            including high-contrast ivory and deep-teal surfaces, minimum 44px touch targets,
            keyboard navigation, semantic landmarks, and reduced-motion support.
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
