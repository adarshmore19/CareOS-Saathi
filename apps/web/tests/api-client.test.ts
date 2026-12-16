import { describe, expect, it, vi } from "vitest";
import { ApiClientError, apiRequest } from "@/lib/api-client";

describe("apiRequest", () => {
  it("returns parsed JSON payload on 200 OK", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ status: "success", data: { healthy: true } }), {
        status: 200,
        headers: { "content-type": "application/json" },
      })
    );

    const res = await apiRequest<{ status: string; data: { healthy: boolean } }>("/health");
    expect(res.data.healthy).toBe(true);
  });

  it("throws ApiClientError with backend code on HTTP error envelope", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          status: "error",
          error: { code: "SERVICE_UNAVAILABLE", message: "Dependencies unavailable" },
        }),
        { status: 503, headers: { "content-type": "application/json" } }
      )
    );

    await expect(apiRequest("/health/ready")).rejects.toMatchObject({
      name: "ApiClientError",
      status: 503,
      code: "SERVICE_UNAVAILABLE",
      message: "Dependencies unavailable",
    });
  });

  it("throws ApiClientError with NETWORK_ERROR when fetch rejects", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new Error("connect ECONNREFUSED"));

    const promise = apiRequest("/health");
    await expect(promise).rejects.toBeInstanceOf(ApiClientError);
    await expect(promise).rejects.toMatchObject({ code: "NETWORK_ERROR", status: 0 });
  });
});
