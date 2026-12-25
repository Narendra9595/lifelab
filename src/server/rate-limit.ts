interface Bucket {
  count: number;
  resetAt: number;
}

const globalRateMap = globalThis as unknown as {
  __lifelabRateLimits?: Map<string, Bucket>;
};

function getMap() {
  if (!globalRateMap.__lifelabRateLimits) {
    globalRateMap.__lifelabRateLimits = new Map();
  }
  return globalRateMap.__lifelabRateLimits;
}

export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const map = getMap();
  const existing = map.get(key);

  if (!existing || existing.resetAt <= now) {
    map.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSec: 0 };
  }

  if (existing.count >= limit) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }

  existing.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}
