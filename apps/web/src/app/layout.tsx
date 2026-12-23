import type { Metadata } from "next";
import { ElderModeProvider } from "@/lib/accessibility/elder-mode-context";
import { LanguageProvider } from "@/lib/i18n/language-context";
import "@/styles/globals.css";

export const metadata: Metadata = {
  title: {
    default: "CareOS Saathi — Care that grows with you",
    template: "%s | CareOS Saathi",
  },
  description:
    "Healthcare support, government benefits and family coordination, thoughtfully brought together in English, Hindi, and Marathi.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-[#008080] focus:px-4 focus:py-2.5 focus:text-base focus:font-medium focus:text-[#fffff0]"
        >
          Skip to main content
        </a>
        <ElderModeProvider>
          <LanguageProvider>{children}</LanguageProvider>
        </ElderModeProvider>
      </body>
    </html>
  );
}
