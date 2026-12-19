import type { Metadata } from "next";
import { DemoLoginCards } from "@/components/demo/demo-login-cards";
import { PublicFooter } from "@/components/marketing/public-footer";
import { PublicHeader } from "@/components/marketing/public-header";

export const metadata: Metadata = {
  title: "Interactive Frontend Demo",
  description:
    "Explore CareOS Saathi locally in Frontend-Only Demo Mode across Elder, Family Member, Caretaker, and Administrator roles.",
};

export default function DemoPage() {
  return (
    <div className="min-h-screen bg-[#fffff0] text-[#1c2526]">
      <PublicHeader />
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8"
      >
        <DemoLoginCards />
      </main>
      <PublicFooter />
    </div>
  );
}
