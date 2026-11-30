import { Router } from 'express';
import type { Container } from '../../container.js';
import { asyncHandler } from '../../core/http.js';
import { validate } from '../../core/validate.js';
import { createAuthController } from './auth.controller.js';
import { loginSchema } from './auth.schema.js';

/**
 * Mounted at /api/auth BEFORE the global requireAuth, so each route opts in explicitly.
 *   POST /login   public   { email | username, password } -> 200 { user } + httpOnly cookie
 *   POST /logout  public   clears the cookie -> 204
 *   GET  /me      session  -> 200 { user }
 */
export function authRoutes(c: Container): Router {
  const r = Router();
  const ctl = createAuthController(c);
  r.post('/login', validate({ body: loginSchema }), asyncHandler(ctl.login));
  r.post('/logout', asyncHandler(ctl.logout));
  r.get('/me', c.requireAuth, asyncHandler(ctl.me));
  return r;
}
