import { describe, expect, it } from 'vitest';
import { clientKeyOf, createRateLimiter } from './rate-limit';

describe('rate limiter', () => {
  it('allows `limit` requests per window per client, then reports when to retry', () => {
    let t = 0;
    const limiter = createRateLimiter({ limit: 2, windowMs: 60_000, now: () => t });
    expect(limiter.check('a').allowed).toBe(true);
    t = 10_000;
    expect(limiter.check('a').allowed).toBe(true);
    expect(limiter.check('a')).toEqual({ allowed: false, retryAfterSeconds: 50 });
    expect(limiter.check('b').allowed).toBe(true);
    t = 60_000;
    expect(limiter.check('a').allowed).toBe(true);
  });

  it('keeps memory bounded', () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: () => 0, maxClients: 2 });
    limiter.check('a');
    limiter.check('b');
    limiter.check('c');
    expect(limiter.check('a').allowed).toBe(true); // 'a' was evicted
  });

  it('identifies the client from forwarding headers', () => {
    expect(clientKeyOf(new Request('http://x', { headers: { 'x-forwarded-for': '1.2.3.4, 10.0.0.1' } }))).toBe('1.2.3.4');
    expect(clientKeyOf(new Request('http://x', { headers: { 'x-vercel-forwarded-for': '5.6.7.8' } }))).toBe('5.6.7.8');
    expect(clientKeyOf(new Request('http://x'))).toBe('unknown');
  });
});
