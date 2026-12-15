// Sliding-window rate limiter: at most `limit` tool calls per `windowMs` per user
// (KAN-57 default: 60 per minute). In-memory per function instance; a best-effort guard,
// not a global quota.

export const DEFAULT_LIMIT = 60;
export const DEFAULT_WINDOW_MS = 60_000;

export type RateLimiter = { allow: (userId: string) => boolean };

export function createRateLimiter(
  options: { limit?: number; windowMs?: number; now?: () => number } = {},
): RateLimiter {
  const limit = options.limit ?? DEFAULT_LIMIT;
  const windowMs = options.windowMs ?? DEFAULT_WINDOW_MS;
  const now = options.now ?? Date.now;
  const calls = new Map<string, number[]>();

  return {
    allow(userId) {
      const t = now();
      const recent = (calls.get(userId) ?? []).filter((ts) => t - ts < windowMs);
      if (recent.length >= limit) {
        calls.set(userId, recent);
        return false;
      }
      calls.set(userId, [...recent, t]);
      if (calls.size > 10_000) {
        for (const [id, stamps] of calls) if (stamps.every((ts) => t - ts >= windowMs)) calls.delete(id);
      }
      return true;
    },
  };
}
