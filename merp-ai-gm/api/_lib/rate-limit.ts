export interface RateLimitDecision {
  readonly allowed: boolean;
  /** Seconds until the next request would be allowed (0 when allowed). */
  readonly retryAfterSeconds: number;
}

export interface RateLimiter {
  check(clientKey: string): RateLimitDecision;
}

/**
 * Sliding-window limiter: at most `limit` requests per client per `windowMs`.
 * In-memory, so on Vercel it is per function instance. A shared limit needs a Vercel Firewall rate-limit
 * rule or a shared store (see FEATURES.md PLAT-06).
 */
export function createRateLimiter(options: { readonly limit: number; readonly windowMs: number; readonly now?: () => number; readonly maxClients?: number }): RateLimiter {
  const now = options.now ?? (() => Date.now());
  const maxClients = options.maxClients ?? 10_000;
  const hits = new Map<string, number[]>();
  return {
    check(clientKey: string): RateLimitDecision {
      const t = now();
      const recent = (hits.get(clientKey) ?? []).filter((at) => t - at < options.windowMs);
      if (recent.length >= options.limit) {
        hits.set(clientKey, recent);
        const oldest = recent[0] ?? t;
        return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((oldest + options.windowMs - t) / 1000)) };
      }
      recent.push(t);
      hits.delete(clientKey);
      hits.set(clientKey, recent);
      // Forget the least recently seen clients so memory stays bounded.
      while (hits.size > maxClients) {
        const first = hits.keys().next();
        if (first.done === true) break;
        hits.delete(first.value);
      }
      return { allowed: true, retryAfterSeconds: 0 };
    },
  };
}

/** The client's address as Vercel (or the dev server) reports it. */
export function clientKeyOf(request: Request): string {
  const forwarded = request.headers.get('x-vercel-forwarded-for') ?? request.headers.get('x-forwarded-for') ?? request.headers.get('x-real-ip');
  return forwarded?.split(',')[0]?.trim() || 'unknown';
}
