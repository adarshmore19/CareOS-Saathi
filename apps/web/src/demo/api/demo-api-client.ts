import {
  dispatchDemoApiRequest,
  dispatchDemoBlobRequest,
  dispatchDemoUploadRequest,
} from "@/demo/api/demo-handlers";
import { DemoHttpError } from "@/demo/services/access";
import { ApiClientError } from "@/lib/api-error";

let demoLatencyMs = 45;

export function setDemoLatencyMs(ms: number): void {
  demoLatencyMs = Math.max(0, ms);
}

async function simulateLatency(): Promise<void> {
  if (demoLatencyMs <= 0 || process.env.NODE_ENV === "test") return;
  await new Promise((resolve) => setTimeout(resolve, demoLatencyMs));
}

function rethrowAsApiClientError(err: unknown): never {
  if (err instanceof DemoHttpError) {
    throw new ApiClientError(err.message, err.status, err.code);
  }
  if (err instanceof ApiClientError) {
    throw err;
  }
  throw new ApiClientError(
    err instanceof Error ? err.message : "Simulated demo backend failure.",
    500,
    "DEMO_INTERNAL_ERROR"
  );
}

export async function handleDemoApiRequest<T>(
  path: string,
  options: { method?: string; body?: unknown } = {}
): Promise<T> {
  await simulateLatency();
  try {
    return (await dispatchDemoApiRequest(options.method ?? "GET", path, options.body)) as T;
  } catch (err) {
    rethrowAsApiClientError(err);
  }
}

export async function handleDemoUploadRequest<T>(path: string, formData: FormData): Promise<T> {
  await simulateLatency();
  try {
    return (await dispatchDemoUploadRequest(path, formData)) as T;
  } catch (err) {
    rethrowAsApiClientError(err);
  }
}

export async function handleDemoBlobRequest(
  path: string
): Promise<{ blob: Blob; mimeType: string }> {
  await simulateLatency();
  try {
    return dispatchDemoBlobRequest(path);
  } catch (err) {
    rethrowAsApiClientError(err);
  }
}

export const demoApi = {
  get<T>(path: string): Promise<T> {
    return handleDemoApiRequest<T>(path, { method: "GET" });
  },
  post<T>(path: string, body?: unknown): Promise<T> {
    return handleDemoApiRequest<T>(path, { method: "POST", body });
  },
  patch<T>(path: string, body?: unknown): Promise<T> {
    return handleDemoApiRequest<T>(path, { method: "PATCH", body });
  },
  put<T>(path: string, body?: unknown): Promise<T> {
    return handleDemoApiRequest<T>(path, { method: "PUT", body });
  },
  delete<T>(path: string): Promise<T> {
    return handleDemoApiRequest<T>(path, { method: "DELETE" });
  },
  upload<T>(path: string, formData: FormData): Promise<T> {
    return handleDemoUploadRequest<T>(path, formData);
  },
  blob(path: string): Promise<{ blob: Blob; mimeType: string }> {
    return handleDemoBlobRequest(path);
  },
};
