import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import NotFoundPage from "@/app/not-found";
import { SectionPlaceholder } from "@/components/dashboard/section-placeholder";
import { LanguageProvider } from "@/lib/i18n/language-context";
import { isSafeRedirectPath } from "@/lib/navigation";

describe("NotFoundPage, SectionPlaceholder, and Redirect Safety", () => {
  it("renders accessible not-found page with overview return link", () => {
    render(
      <LanguageProvider>
        <NotFoundPage />
      </LanguageProvider>
    );

    expect(screen.getByRole("heading", { name: "Page not found" })).toBeInTheDocument();
    const backLink = screen.getByRole("link", { name: /Back to Overview/i });
    expect(backLink).toHaveAttribute("href", "/");
  });

  it("renders placeholder section clearly marked as upcoming", () => {
    render(
      <LanguageProvider>
        <SectionPlaceholder
          sectionId="schemes"
          title="Government Schemes"
          description="Discover welfare programs."
          plannedPhase="Phase 3"
          scopeSummary="Eligibility evaluation module."
        />
      </LanguageProvider>
    );

    expect(screen.getByRole("heading", { name: "Government Schemes" })).toBeInTheDocument();
    expect(screen.getByText("Upcoming Module Placeholder")).toBeInTheDocument();
    expect(screen.getByText("Phase 3")).toBeInTheDocument();
  });

  it("blocks open-redirect vectors while allowing safe internal paths", () => {
    expect(isSafeRedirectPath("/dashboard/elder")).toBe("/dashboard/elder");
    expect(isSafeRedirectPath("/onboarding?step=2")).toBe("/onboarding?step=2");
    expect(isSafeRedirectPath("https://evil.example")).toBe("/dashboard");
    expect(isSafeRedirectPath("//evil.example")).toBe("/dashboard");
    expect(isSafeRedirectPath("/\\evil.example")).toBe("/dashboard");
    expect(isSafeRedirectPath("/dashboard\nSet-Cookie:evil=1")).toBe("/dashboard");
    expect(isSafeRedirectPath(null)).toBe("/dashboard");
  });
});
