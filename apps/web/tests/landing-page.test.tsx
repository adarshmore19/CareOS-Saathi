import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LandingPage } from "@/components/marketing/landing-page";
import { ElderModeProvider } from "@/lib/accessibility/elder-mode-context";
import { LanguageProvider } from "@/lib/i18n/language-context";

describe("Public Landing Page & Translations", () => {
  it("renders all required Art Nouveau Florido sections and honest capability labels", () => {
    render(
      <LanguageProvider>
        <LandingPage />
      </LanguageProvider>
    );

    expect(screen.getByRole("heading", { name: "Care that grows with you." })).toBeInTheDocument();
    expect(
      screen.getByText(
        "Healthcare support, government benefits and family coordination, thoughtfully brought together."
      )
    ).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /Get started/i }).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole("link", { name: "Demo" })).toHaveAttribute("href", "/demo");
    expect(screen.getByRole("link", { name: /Discover how it works/i })).toBeInTheDocument();

    expect(
      screen.getByRole("heading", { name: "Current workspace capabilities" })
    ).toBeInTheDocument();
    expect(screen.getAllByText("Active").length).toBe(4);
    expect(screen.getByText("Active · Hybrid")).toBeInTheDocument();
    expect(screen.getAllByText("Available").length).toBe(5);
    expect(screen.queryByText(/Upcoming · Phase/i)).not.toBeInTheDocument();

    expect(
      screen.getByRole("heading", { name: "Platform features in action" })
    ).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /Art Nouveau Florido Landing/i })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /Admin Scheme & Audit Overview/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Verified Schemes & Eligibility Engine/i }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Close preview/i }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    expect(screen.getByRole("heading", { name: "Elders" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Families" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Caretakers" })).toBeInTheDocument();

    expect(screen.getAllByText(/government authorities/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole("link", { name: "Privacy policy" })).toHaveAttribute(
      "href",
      "/privacy"
    );
    expect(screen.getByRole("link", { name: "Terms of service" })).toHaveAttribute(
      "href",
      "/terms"
    );
    expect(screen.getByRole("link", { name: "Accessibility statement" })).toHaveAttribute(
      "href",
      "/accessibility"
    );
  });

  it("switches UI completely across Hindi and Marathi while keeping verified English legal text", () => {
    render(
      <LanguageProvider>
        <LandingPage />
      </LanguageProvider>
    );

    const selector = screen.getByLabelText("Preferred language");

    // Hindi
    fireEvent.change(selector, { target: { value: "hi" } });
    expect(screen.getAllByRole("link", { name: "शुरू करें" }).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByRole("heading", { name: "वरिष्ठ नागरिक" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "गोपनीयता नीति" })).toBeInTheDocument();
    expect(
      screen.getAllByText(/Final eligibility decisions for government benefits are made solely/i)
        .length
    ).toBeGreaterThanOrEqual(1);

    // Marathi
    fireEvent.change(selector, { target: { value: "mr" } });
    expect(screen.getAllByRole("link", { name: "सुरू करा" }).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByRole("heading", { name: "कुटुंबे" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "गोपनीयता धोरण" })).toBeInTheDocument();
    expect(
      screen.getAllByText(/Final eligibility decisions for government benefits are made solely/i)
        .length
    ).toBeGreaterThanOrEqual(1);
  });

  it("toggles global Elder-Friendly Easy View mode across document root and localized labels", () => {
    document.cookie = "careos_lang=en; path=/";
    render(
      <ElderModeProvider>
        <LanguageProvider>
          <LandingPage />
        </LanguageProvider>
      </ElderModeProvider>
    );

    const toggle = screen.getAllByTestId("elder-mode-toggle")[0]!;
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    expect(toggle).toHaveTextContent("Easy View");
    expect(document.documentElement.classList.contains("elder-friendly")).toBe(false);

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(toggle).toHaveTextContent("Easy View: ON");
    expect(document.documentElement.classList.contains("elder-friendly")).toBe(true);

    // Localized label updates when switching to Hindi
    fireEvent.change(screen.getByLabelText("Preferred language"), { target: { value: "hi" } });
    expect(toggle).toHaveTextContent("सरल दृश्य: चालू");

    // Toggle back off cleanly
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    expect(document.documentElement.classList.contains("elder-friendly")).toBe(false);
  });
});
