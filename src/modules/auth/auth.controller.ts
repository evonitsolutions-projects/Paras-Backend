import type { Request, Response } from 'express';
import type { Container } from '../../container.js';
import { AUTH_COOKIE, authCookieOptions } from '../../core/auth.js';
import { UnauthorizedError } from '../../core/errors.js';
import { noContent, ok } from '../../core/http.js';
import type { LoginInput } from './auth.schema.js';

export function createAuthController(c: Container) {
  const secure = c.env.COOKIE_SECURE;
  return {
    async login(req: Request, res: Response) {
      const { email, password } = req.body as LoginInput;
      const { user, token } = await c.services.auth.login(email, password);
      res.cookie(AUTH_COOKIE, token, authCookieOptions({ secure, maxAgeMs: c.tokens.expiresInMs }));
      ok(res, { user });
    },
    async logout(_req: Request, res: Response) {
      res.clearCookie(AUTH_COOKIE, authCookieOptions({ secure }));
      noContent(res);
    },
    async me(req: Request, res: Response) {
      if (!req.user) throw new UnauthorizedError();
      ok(res, { user: await c.services.auth.me(req.user.id) });
    },
  };
}
