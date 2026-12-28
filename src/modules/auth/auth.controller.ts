import type { Request, Response } from 'express';
import type { Container } from '../../container.js';
import { AUTH_COOKIE, authCookieOptions } from '../../core/auth.js';
import { UnauthorizedError } from '../../core/errors.js';
import { noContent, ok } from '../../core/http.js';
import type { ChangePasswordInput, LoginInput } from './auth.schema.js';

export function createAuthController(c: Container) {
  const secure = c.env.COOKIE_SECURE;
  return {
    async login(req: Request, res: Response) {
      const { email, password } = req.body as LoginInput;
      // `X-Client: mobile` = the trip assigner app: only `trip_assigner` users may log in (403 ROLE_NOT_ALLOWED, no cookie).
      // `X-Client: driver` = the driver app: only `driver` users may log in, same token-in-body flow.
      const client = req.get('X-Client');
      const mobile = client === 'mobile';
      const driver = client === 'driver';
      const { user, token } = await c.services.auth.login(email, password, { mobile, driver });
      if (user.role === 'manager') await c.services.audit.record({ actor: user, action: 'login', entity: 'auth', summary: 'Logged in' });
      res.cookie(AUTH_COOKIE, token, authCookieOptions({ secure, maxAgeMs: c.tokens.expiresInMs }));
      // Native clients cannot use the httpOnly cookie: opt in with `X-Client: mobile` to get the token in the body.
      if (mobile || driver) ok(res, { user, token });
      else ok(res, { user });
    },
    async logout(_req: Request, res: Response) {
      res.clearCookie(AUTH_COOKIE, authCookieOptions({ secure }));
      noContent(res);
    },
    async changePassword(req: Request, res: Response) {
      if (!req.user) throw new UnauthorizedError();
      const { currentPassword, newPassword } = req.body as ChangePasswordInput;
      await c.services.auth.changePassword(req.user.id, currentPassword, newPassword);
      noContent(res);
    },
    async me(req: Request, res: Response) {
      if (!req.user) throw new UnauthorizedError();
      ok(res, { user: await c.services.auth.me(req.user.id) });
    },
  };
}
