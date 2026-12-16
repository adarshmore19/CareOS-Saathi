import type { ApiErrorResponse } from "@careos-saathi/shared-types";
import { clientEnv } from "@/lib/env";

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(message: string, status: number, code = "API_ERROR") {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
  }
}

interface RequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  timeoutMs?: number;
  accessToken?: string;
}

function resolveUrl(path: string, baseUrl: string): string {
  const normalizedBase = baseUrl.replace(/\/+$/, "");
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${normalizedBase}${normalizedPath}`;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { body, headers, timeoutMs = 8000, accessToken, ...init } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(resolveUrl(path, clientEnv.NEXT_PUBLIC_API_URL), {
      ...init,
      signal: init.signal ?? controller.signal,
      headers: {
        Accept: "application/json",
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        ...headers,
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });

    const contentType = response.headers.get("content-type") ?? "";
    const isJson = contentType.includes("application/json");
    const parsed = isJson ? ((await response.json()) as unknown) : null;

    if (!response.ok) {
      const errorPayload = parsed as ApiErrorResponse | null;
      const code = errorPayload?.error?.code ?? "HTTP_ERROR";
      const message =
        errorPayload?.error?.message ?? `Request failed with status ${response.status}`;
      throw new ApiClientError(message, response.status, code);
    }

    return parsed as T;
  } catch (error) {
    if (error instanceof ApiClientError) {
      throw error;
    }
    if (error instanceof Error && error.name === "AbortError") {
      throw new ApiClientError("Request to backend API timed out.", 408, "REQUEST_TIMEOUT");
    }
    throw new ApiClientError("Unable to reach backend API service.", 0, "NETWORK_ERROR");
  } finally {
    clearTimeout(timer);
  }
}
