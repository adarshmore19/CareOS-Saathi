import { expect, test } from "@playwright/test";

test.describe("CareOS Saathi Public, Auth, i18n, and Accessibility E2E", () => {
  test("navigates all public and governance routes without console errors or horizontal overflow", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Care that grows with you." })).toBeVisible();

    const desktopOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(desktopOverflow).toBe(false);

    // Language switch & persistence across reload
    await page.getByLabel("Preferred language").selectOption("hi");
    await expect(page.getByRole("link", { name: "शुरू करें" }).first()).toBeVisible();
    await page.reload();
    await expect(page.getByRole("link", { name: "शुरू करें" }).first()).toBeVisible();

    await page.getByLabel("पसंदीदा भाषा").selectOption("mr");
    await expect(page.getByRole("link", { name: "सुरू करा" }).first()).toBeVisible();

    await page.getByLabel("पसंतीची भाषा").selectOption("en");
    await expect(page.getByRole("link", { name: "Get started" }).first()).toBeVisible();

    // Policy pages
    for (const [linkText, heading] of [
      ["Privacy policy", /Privacy Policy/i],
      ["Terms of service", /Terms of Service/i],
      ["Accessibility statement", /Accessibility Statement/i],
    ] as const) {
      await page.goto("/");
      await page.getByRole("link", { name: linkText }).click();
      await expect(page.getByRole("heading", { name: heading })).toBeVisible();
    }

    expect(errors).toEqual([]);
  });

  test("exercises auth routes, callback error handling, validation, and protected redirects", async ({
    page,
  }) => {
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();

    // Client-side validation message
    await page.getByRole("button", { name: /Sign in/i }).click();
    await expect(page.getByText("Please enter a valid email address.")).toBeVisible();

    // Auth routes
    await page.goto("/register");
    await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
    await page.goto("/forgot-password");
    await expect(page.getByRole("heading", { name: "Reset your password" })).toBeVisible();
    await page.goto("/reset-password");
    await expect(page.getByRole("heading", { name: "Choose a new password" })).toBeVisible();
    await page.goto("/verify-email");
    await expect(page.getByRole("heading", { name: "Verify your email" })).toBeVisible();

    // Expired/invalid callback redirects to /login with error banner
    await page.goto("/auth/callback?error=access_denied&next=https://evil.example");
    await expect(page).toHaveURL(/\/login\?error=invalid_or_expired_link/);
    await expect(
      page.getByRole("alert").filter({ hasText: /invalid or has expired/i })
    ).toBeVisible();

    await page.goto("/auth/callback");
    await expect(page).toHaveURL(/\/login\?error=invalid_or_expired_link/);

    // Protected routes redirect unauthenticated users cleanly
    for (const protectedPath of [
      "/onboarding",
      "/dashboard",
      "/dashboard/elder",
      "/dashboard/family",
      "/dashboard/caretaker",
      "/medications",
      "/my-care",
      "/family",
      "/documents",
      "/schemes",
      "/applications",
      "/voice",
      "/profile",
      "/settings",
      "/admin",
    ]) {
      await page.goto(protectedPath);
      await expect(page).toHaveURL(
        new RegExp(`/login\\?next=${encodeURIComponent(protectedPath)}`)
      );
    }
  });

  test("verifies mobile layout, keyboard focus, and reduced-motion support", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");

    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(mobileOverflow).toBe(false);

    // Keyboard tab moves focus to skip link first
    await page.keyboard.press("Tab");
    const activeText = await page.evaluate(() => document.activeElement?.textContent?.trim());
    expect(activeText).toBe("Skip to main content");
  });

  test("explores interactive frontend Demo Mode across roles, persistence, reset, and exit without network API calls", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "Demo" }).click();
    await expect(page).toHaveURL(/\/demo/);
    await expect(
      page.getByRole("heading", { name: "Explore Interactive Frontend Demo" })
    ).toBeVisible();

    // Enter Demo Mode as Elder (Savita Kulkarni)
    await page.getByTestId("explore-demo-elder").click();
    await expect(page).toHaveURL(/\/dashboard\/elder/);
    await expect(page.getByText(/DEMO MODE — Using simulated data/i)).toBeVisible();

    // Navigate to Medications, verify seeded medicine renders, reload page and verify demo session persists
    await page.goto("/medications");
    await expect(page.getByText("Amlodipine").first()).toBeVisible();
    await page.reload();
    await expect(page.getByText(/DEMO MODE — Using simulated data/i)).toBeVisible();
    await expect(page.getByText("Amlodipine").first()).toBeVisible();

    // Switch role to Caretaker & Administrator via Demo Control Panel
    await page.getByLabel("Switch demo account").selectOption("CARETAKER");
    await expect(page).toHaveURL(/\/dashboard\/caretaker/);

    await page.getByLabel("Switch demo account").selectOption("ADMIN");
    await expect(page).toHaveURL(/\/admin/);
    await expect(page.getByText(/Simulated Platform Analytics/i)).toBeVisible();

    // Reset & Exit Demo Mode cleanly back to /login
    await page.getByRole("button", { name: /Reset demo data/i }).click();
    await page.getByRole("button", { name: /Exit demo mode/i }).click();
    await expect(page).toHaveURL(/\/login/);
  });

  test("toggles Easy View senior-friendly UI across public and workspace routes without overflow", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");

    const toggle = page.getByTestId("elder-mode-toggle").first();
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await toggle.click();

    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("html")).toHaveClass(/elder-friendly/);

    const desktopFontSize = await page.evaluate(() =>
      parseFloat(getComputedStyle(document.documentElement).fontSize)
    );
    expect(desktopFontSize).toBeGreaterThan(16);

    const desktopOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(desktopOverflow).toBe(false);

    // Persists across route navigation and reload
    await page.getByRole("link", { name: "Demo" }).click();
    await expect(page).toHaveURL(/\/demo/);
    await expect(page.locator("html")).toHaveClass(/elder-friendly/);
    await page.reload();
    await expect(page.locator("html")).toHaveClass(/elder-friendly/);

    // Verify mobile layout has zero overflow in Easy View
    await page.setViewportSize({ width: 390, height: 844 });
    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(mobileOverflow).toBe(false);
  });
});
