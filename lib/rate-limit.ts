import { ApiError } from "./api-utils";

// Best-effort, per server instance (serverless instances do not share memory).
// Good enough to stop accidental loops; use Vercel Firewall / Upstash Ratelimit for real protection.
const hits = new Map<string, number[]>();

export function rateLimit(key: string, limit = 10, windowMs = 60_000): void {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= limit) {
    throw new ApiError(429, "rate_limited", "Too many requests. Please wait a minute and try again.");
  }
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) hits.clear(); // crude memory guard
}
