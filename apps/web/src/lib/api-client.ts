import type { ApiErrorResponse } from "@careos-saathi/shared-types";
import {
  handleDemoApiRequest,
  handleDemoBlobRequest,
  handleDemoUploadRequest,
} from "@/demo/api/demo-api-client";
import { getApplicationMode, isDemoModeActive } from "@/demo/auth/demo-auth";
import type { ApplicationMode, ApplicationServices } from "@/demo/types/demo-types";
import { ApiClientError } from "@/lib/api-error";
import { clientEnv } from "@/lib/env";

export { ApiClientError };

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

async function liveApiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { body, headers, timeoutMs = 20000, accessToken, ...init } = options;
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

async function liveApiUploadRequest<T>(
  path: string,
  formData: FormData,
  accessToken?: string,
  timeoutMs = 20000
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(resolveUrl(path, clientEnv.NEXT_PUBLIC_API_URL), {
      method: "POST",
      body: formData,
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
    });
    const contentType = response.headers.get("content-type") ?? "";
    const isJson = contentType.includes("application/json");
    const parsed = isJson ? ((await response.json()) as unknown) : null;
    if (!response.ok) {
      const errorPayload = parsed as ApiErrorResponse | null;
      throw new ApiClientError(
        errorPayload?.error?.message ?? `Upload failed with status ${response.status}`,
        response.status,
        errorPayload?.error?.code ?? "HTTP_ERROR"
      );
    }
    return parsed as T;
  } catch (error) {
    if (error instanceof ApiClientError) throw error;
    if (error instanceof Error && error.name === "AbortError") {
      throw new ApiClientError("Upload request timed out.", 408, "REQUEST_TIMEOUT");
    }
    throw new ApiClientError("Unable to upload file to backend API.", 0, "NETWORK_ERROR");
  } finally {
    clearTimeout(timer);
  }
}

async function liveApiBlobRequest(
  path: string,
  accessToken?: string,
  timeoutMs = 15000
): Promise<{ blob: Blob; mimeType: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(resolveUrl(path, clientEnv.NEXT_PUBLIC_API_URL), {
      signal: controller.signal,
      headers: {
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
    });
    if (!response.ok) {
      throw new ApiClientError(
        `Unable to load file (${response.status}).`,
        response.status,
        "HTTP_ERROR"
      );
    }
    const blob = await response.blob();
    return { blob, mimeType: response.headers.get("content-type") ?? blob.type };
  } catch (error) {
    if (error instanceof ApiClientError) throw error;
    throw new ApiClientError("Unable to fetch document file.", 0, "NETWORK_ERROR");
  } finally {
    clearTimeout(timer);
  }
}

export function getApplicationServices(
  mode: ApplicationMode = getApplicationMode()
): ApplicationServices {
  if (mode === "demo") {
    return {
      mode: "demo",
      api: {
        request: <T>(path: string, options: RequestOptions = {}) =>
          handleDemoApiRequest<T>(path, { method: options.method, body: options.body }),
        upload: <T>(path: string, formData: FormData) => handleDemoUploadRequest<T>(path, formData),
        blob: (path: string) => handleDemoBlobRequest(path),
      },
    };
  }
  return {
    mode: "production",
    api: {
      request: liveApiRequest,
      upload: liveApiUploadRequest,
      blob: liveApiBlobRequest,
    },
  };
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  if (isDemoModeActive()) {
    return handleDemoApiRequest<T>(path, { method: options.method, body: options.body });
  }
  return liveApiRequest<T>(path, options);
}

export async function apiUploadRequest<T>(
  path: string,
  formData: FormData,
  accessToken?: string,
  timeoutMs = 20000
): Promise<T> {
  if (isDemoModeActive()) {
    return handleDemoUploadRequest<T>(path, formData);
  }
  return liveApiUploadRequest<T>(path, formData, accessToken, timeoutMs);
}

export async function apiBlobRequest(
  path: string,
  accessToken?: string,
  timeoutMs = 15000
): Promise<{ blob: Blob; mimeType: string }> {
  if (isDemoModeActive()) {
    return handleDemoBlobRequest(path);
  }
  return liveApiBlobRequest(path, accessToken, timeoutMs);
}
