import type { RequestHandler } from 'express';
import { TooManyRequestsError } from './errors.js';

export interface RateLimitOptions {
  /** Attempts allowed per window and per client. */
  max: number;
  windowMs: number;
  /** Test hook. */
  now?: () => number;
}

/**
 * Fixed-window limiter keyed by client address (behind the proxy `req.ip` is the real client: see `trust proxy`).
 * In memory, so it is per process; enough to stop password guessing on /auth/login.
 */
export function createRateLimiter({ max, windowMs, now = Date.now }: RateLimitOptions): RequestHandler {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return (req, _res, next) => {
    const t = now();
    if (hits.size > 5000) for (const [k, v] of hits) if (v.resetAt <= t) hits.delete(k);
    const key = req.ip ?? 'unknown';
    const h = hits.get(key);
    if (!h || h.resetAt <= t) {
      hits.set(key, { count: 1, resetAt: t + windowMs });
      return next();
    }
    h.count += 1;
    if (h.count > max) return next(new TooManyRequestsError());
    next();
  };
}
