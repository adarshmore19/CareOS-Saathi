export function isoDateOffset(days: number): string {
  const date = new Date(Date.now() + days * 86_400_000);
  return date.toISOString().slice(0, 10);
}

export function isoDateTimeOffset(days: number, hours = 10, minutes = 0): string {
  const date = new Date(Date.now() + days * 86_400_000);
  date.setUTCHours(hours - 5, minutes - 30, 0, 0); // Approximate IST offset -> UTC cleanly
  return date.toISOString();
}

export function demoNowIso(): string {
  return new Date().toISOString();
}

export function nextDemoId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID().slice(0, 12)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
