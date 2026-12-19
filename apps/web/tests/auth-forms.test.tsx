import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";
import { LoginForm } from "@/components/auth/login-form";
import { RegisterForm } from "@/components/auth/register-form";

const pushMock = vi.fn();
const refreshMock = vi.fn();
const signUpMock = vi.fn();
const signInMock = vi.fn();
const resetPasswordMock = vi.fn();

let searchParamsValue = new URLSearchParams();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, refresh: refreshMock }),
  useSearchParams: () => searchParamsValue,
}));

vi.mock("@/lib/supabase/client", () => ({
  createSupabaseBrowserClient: () => ({
    auth: {
      signUp: signUpMock,
      signInWithPassword: signInMock,
      resetPasswordForEmail: resetPasswordMock,
    },
  }),
}));

describe("Authentication Forms", () => {
  it("validates password confirmation and consent on registration before calling Supabase", async () => {
    render(<RegisterForm />);

    fireEvent.input(screen.getByLabelText("Full name"), { target: { value: "Asha Deshmukh" } });
    fireEvent.input(screen.getByLabelText("Email address"), {
      target: { value: "asha@example.com" },
    });
    fireEvent.input(screen.getByLabelText("Password"), { target: { value: "CarePass123" } });
    fireEvent.input(screen.getByLabelText("Confirm password"), {
      target: { value: "Mismatch123" },
    });

    fireEvent.click(screen.getByRole("button", { name: /Create account/i }));

    await waitFor(() => {
      expect(screen.getByText("Passwords do not match.")).toBeInTheDocument();
    });
    expect(signUpMock).not.toHaveBeenCalled();

    // Fix password match and check consent
    fireEvent.input(screen.getByLabelText("Confirm password"), {
      target: { value: "CarePass123" },
    });
    fireEvent.click(screen.getByRole("checkbox"));
    signUpMock.mockResolvedValueOnce({ data: { session: null }, error: null });

    fireEvent.click(screen.getByRole("button", { name: /Create account/i }));

    await waitFor(() => {
      expect(signUpMock).toHaveBeenCalledTimes(1);
      expect(pushMock).toHaveBeenCalledWith("/verify-email?email=asha%40example.com");
    });
  });

  it("shows accessible alert when login fails", async () => {
    signInMock.mockResolvedValueOnce({ error: { message: "Invalid login credentials" } });

    render(<LoginForm />);

    fireEvent.input(screen.getByLabelText("Email address"), {
      target: { value: "elder@example.com" },
    });
    fireEvent.input(screen.getByLabelText("Password"), { target: { value: "WrongPass123" } });
    fireEvent.click(screen.getByRole("button", { name: /Sign in/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/Invalid email or password/i);
    });
  });

  it("submits password reset request and renders confirmation state", async () => {
    resetPasswordMock.mockResolvedValueOnce({ error: null });

    render(<ForgotPasswordForm />);

    fireEvent.input(screen.getByLabelText("Email address"), {
      target: { value: "elder@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Send reset link/i }));

    await waitFor(() => {
      expect(resetPasswordMock).toHaveBeenCalledTimes(1);
      expect(screen.getByRole("status")).toHaveTextContent(/password reset link has been sent/i);
    });
  });

  it("displays accessible error banner when auth callback link is expired or invalid", () => {
    searchParamsValue = new URLSearchParams("error=invalid_or_expired_link");
    render(<LoginForm />);
    expect(screen.getByRole("alert")).toHaveTextContent(/invalid or has expired/i);
    searchParamsValue = new URLSearchParams();
  });

  it("renders demo accounts card by default and supports custom password override", async () => {
    vi.resetModules();
    vi.stubEnv("NEXT_PUBLIC_DEMO_USER_PASSWORD", "DemoTestPass123!");
    const { LoginForm: EnvLoginForm } = await import("@/components/auth/login-form");

    render(<EnvLoginForm />);

    const demoBtn = screen.getByRole("button", { name: /Use Family · Rohan Deshmukh/i });
    fireEvent.click(demoBtn);

    expect(screen.getByLabelText("Email address")).toHaveValue("demo-family@careos-saathi.example");
    expect(screen.getByLabelText("Password")).toHaveValue("DemoTestPass123!");
    vi.unstubAllEnvs();
  });

  it("hides demo accounts card when NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS is false", async () => {
    vi.resetModules();
    vi.stubEnv("NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS", "false");
    const { LoginForm: HiddenLoginForm } = await import("@/components/auth/login-form");

    render(<HiddenLoginForm />);

    expect(screen.queryByRole("button", { name: /Use Admin · Saathi Coordinator/i })).toBeNull();
    vi.unstubAllEnvs();
  });
});
