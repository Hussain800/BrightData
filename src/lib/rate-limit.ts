// In-process single-flight + token-bucket rate limit for the streaming run
// endpoint. Defends a public deployment from one client triggering 11 parallel
// Browser API captures in a tight loop (which both costs money and trips BD
// anti-abuse). Process-local — for a multi-instance deploy, swap to Redis.

interface Bucket {
  /** When the current single-flight slot is in use, this is the start ms. */
  inflight: number | null;
  /** Token-bucket: tokens available, last refill ms. */
  tokens: number;
  last: number;
}

const buckets = new Map<string, Bucket>();
const CAP = 5;           // max bursts
const REFILL_PER_MIN = 6; // 6 / min = 10s per token
const SINGLEFLIGHT_MS = 90_000;

export type RateDecision = { ok: true } | { ok: false; reason: string; retry_after_ms: number };

export function rateCheck(clientKey: string): RateDecision {
  const now = Date.now();
  let b = buckets.get(clientKey);
  if (!b) {
    b = { inflight: null, tokens: CAP, last: now };
    buckets.set(clientKey, b);
  }
  // Refill
  const elapsed = now - b.last;
  const refill = (elapsed / 60_000) * REFILL_PER_MIN;
  b.tokens = Math.min(CAP, b.tokens + refill);
  b.last = now;

  // Single-flight: one active run per client at a time.
  if (b.inflight !== null && now - b.inflight < SINGLEFLIGHT_MS) {
    return {
      ok: false,
      reason: "single_flight_active",
      retry_after_ms: SINGLEFLIGHT_MS - (now - b.inflight),
    };
  }

  if (b.tokens < 1) {
    const retry = Math.ceil((1 - b.tokens) * (60_000 / REFILL_PER_MIN));
    return { ok: false, reason: "rate_limited", retry_after_ms: retry };
  }

  b.tokens -= 1;
  b.inflight = now;
  return { ok: true };
}

/** Mark the current single-flight slot as finished. Idempotent. */
export function rateRelease(clientKey: string): void {
  const b = buckets.get(clientKey);
  if (b) b.inflight = null;
}

/** Best-effort client identifier from a request. */
export function clientKeyFromHeaders(headers: Headers): string {
  // Prefer forwarded IPs (Vercel sets x-forwarded-for); fall back to user-agent.
  const xff = headers.get("x-forwarded-for");
  if (xff) return "ip:" + xff.split(",")[0].trim();
  const realIp = headers.get("x-real-ip");
  if (realIp) return "ip:" + realIp;
  return "ua:" + (headers.get("user-agent") || "anon").slice(0, 64);
}
