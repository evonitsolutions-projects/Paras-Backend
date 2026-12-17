import { Router } from 'express';
import type { Container } from '../../container.js';
import { asyncHandler } from '../../core/http.js';
import { createRateLimiter } from '../../core/rateLimit.js';
import { validate } from '../../core/validate.js';
import { createAuthController } from './auth.controller.js';
import { changePasswordSchema, loginSchema } from './auth.schema.js';

/**
 * Mounted at /api/auth BEFORE the global requireAuth, so each route opts in explicitly.
 *   POST /login   public   { email | username, password } -> 200 { user: { id, email, username, role } } + httpOnly cookie
 *                          with header `X-Client: mobile` -> 200 { user, token } (cookie still set);
 *                          only role trip_assigner, others 403 ROLE_NOT_ALLOWED (no cookie, no token)
 *   POST /logout  public   clears the cookie -> 204 (mobile clients just drop their stored token)
 *   GET  /me      session  -> 200 { user }
 *   POST /change-password  session  { currentPassword, newPassword } -> 204; wrong current -> 400 INVALID_CURRENT_PASSWORD
 * "session" = `prl_token` cookie, or `Authorization: Bearer <token>` when no cookie is sent.
 */
export function authRoutes(c: Container): Router {
  const r = Router();
  const ctl = createAuthController(c);
  // 20 tries per 15 minutes per address; off under test (many logins per run).
  const loginLimit = c.env.NODE_ENV === 'test' ? [] : [createRateLimiter({ max: 20, windowMs: 15 * 60_000 })];
  r.post('/login', ...loginLimit, validate({ body: loginSchema }), asyncHandler(ctl.login));
  r.post('/logout', asyncHandler(ctl.logout));
  r.post('/change-password', c.requireAuth, validate({ body: changePasswordSchema }), asyncHandler(ctl.changePassword));
  r.get('/me', c.requireAuth, asyncHandler(ctl.me));
  return r;
}
