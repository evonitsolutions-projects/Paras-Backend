import type { CookieOptions, RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { UnauthorizedError } from './errors.js';
import { DEFAULT_ROLE, isRole, type Role } from './roles.js';

/** Identity carried in the JWT and exposed as `req.user` on authenticated routes. */
export interface AuthUser {
  id: number;
  email: string;
  role: Role;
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
      jwt.sign({ email: user.email, role: user.role }, opts.secret, {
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
        // Tokens signed before roles existed have no `role` claim: every such user was an admin.
        const role: unknown = 'role' in payload ? payload.role : DEFAULT_ROLE;
        if (!isRole(role)) throw new Error('bad role');
        return { id, email: payload.email, role };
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

/** Token from `Authorization: Bearer <jwt>`; undefined when absent or malformed. */
function bearerToken(header: string | undefined): string | undefined {
  if (!header) return undefined;
  const m = /^Bearer ([^\s]+)$/.exec(header);
  return m?.[1];
}

/**
 * Rejects with 401 unless the request carries a valid session token; sets `req.user`.
 * Source: the `prl_token` cookie (web) or, if no cookie is present, `Authorization: Bearer <jwt>` (mobile).
 */
export function requireAuth(tokens: TokenService): RequestHandler {
  return (req, _res, next) => {
    const cookie: unknown = req.cookies?.[AUTH_COOKIE];
    const token = typeof cookie === 'string' && cookie ? cookie : bearerToken(req.headers.authorization);
    if (!token) return next(new UnauthorizedError());
    try {
      req.user = tokens.verify(token);
      next();
    } catch (err) {
      next(err);
    }
  };
}
