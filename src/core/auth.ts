import type { CookieOptions, RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { UnauthorizedError } from './errors.js';

/** Identity carried in the JWT and exposed as `req.user` on authenticated routes. */
export interface AuthUser {
  id: number;
  email: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export const AUTH_COOKIE = 'prl_token';

export interface TokenService {
  sign(user: AuthUser): string;
  /** Throws UnauthorizedError for any invalid/expired token. */
  verify(token: string): AuthUser;
  readonly expiresInMs: number;
}

/** '30s' | '15m' | '8h' | '7d' | '60' (seconds) -> milliseconds. */
export function durationToMs(value: string): number {
  const m = /^(\d+)([smhd])?$/.exec(value);
  if (!m) throw new Error(`Invalid duration: ${value}`);
  const unit = { s: 1_000, m: 60_000, h: 3_600_000, d: 86_400_000 }[(m[2] ?? 's') as 's' | 'm' | 'h' | 'd'];
  return Number(m[1]) * unit;
}

export function createTokenService(opts: { secret: string; expiresIn: string }): TokenService {
  const expiresInMs = durationToMs(opts.expiresIn);
  return {
    expiresInMs,
    sign: (user) =>
      jwt.sign({ email: user.email }, opts.secret, {
        algorithm: 'HS256',
        subject: String(user.id),
        expiresIn: Math.floor(expiresInMs / 1000),
      }),
    verify: (token) => {
      try {
        const payload = jwt.verify(token, opts.secret, { algorithms: ['HS256'] });
        if (typeof payload === 'string' || typeof payload.email !== 'string') throw new Error('bad payload');
        const id = Number(payload.sub);
        if (!Number.isSafeInteger(id) || id <= 0) throw new Error('bad subject');
        return { id, email: payload.email };
      } catch {
        throw new UnauthorizedError('Session expired or invalid');
      }
    },
  };
}

/** httpOnly cookie settings for the session token. */
export function authCookieOptions(opts: { secure: boolean; maxAgeMs?: number }): CookieOptions {
  return {
    httpOnly: true,
    secure: opts.secure,
    sameSite: 'lax',
    path: '/',
    ...(opts.maxAgeMs ? { maxAge: opts.maxAgeMs } : {}),
  };
}

/** Rejects with 401 unless the request carries a valid session cookie; sets `req.user`. */
export function requireAuth(tokens: TokenService): RequestHandler {
  return (req, _res, next) => {
    const token: unknown = req.cookies?.[AUTH_COOKIE];
    if (typeof token !== 'string' || !token) return next(new UnauthorizedError());
    try {
      req.user = tokens.verify(token);
      next();
    } catch (err) {
      next(err);
    }
  };
}
