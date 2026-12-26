interface RateLimitBucket {
  count: number;
  resetAt: number;
}

const MAX_RATE_BUCKETS = 10_000;

const globalRateStore = globalThis as unknown as {
  __parnaRateLimits?: Map<string, RateLimitBucket>;
};

const buckets =
  globalRateStore.__parnaRateLimits ?? new Map<string, RateLimitBucket>();
globalRateStore.__parnaRateLimits = buckets;

function pruneBuckets(now: number): void {
  if (buckets.size < MAX_RATE_BUCKETS) return;
  for (const [key, bucket] of buckets.entries()) {
    if (now >= bucket.resetAt) {
      buckets.delete(key);
    }
  }
  while (buckets.size >= MAX_RATE_BUCKETS) {
    const oldestKey = buckets.keys().next().value;
    if (!oldestKey) break;
    buckets.delete(oldestKey);
  }
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "unknown";
}

export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number,
):
  | { allowed: true; remaining: number }
  | { allowed: false; retryAfterSec: number } {
  const now = Date.now();
  pruneBuckets(now);

  const existing = buckets.get(key);
  if (!existing || now >= existing.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: Math.max(0, maxRequests - 1) };
  }

  if (existing.count >= maxRequests) {
    const retryAfterSec = Math.max(
      1,
      Math.ceil((existing.resetAt - now) / 1000),
    );
    return { allowed: false, retryAfterSec };
  }

  existing.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - existing.count),
  };
}

export function resetRateLimit(key: string): void {
  buckets.delete(key);
}
