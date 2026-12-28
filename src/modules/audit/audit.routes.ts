import { Router, type Request, type Response } from 'express';
import type { Container } from '../../container.js';
import { asyncHandler, ok } from '../../core/http.js';
import { validate } from '../../core/validate.js';
import { auditListQuery } from './audit.schema.js';
import type { AuditListQuery } from './audit.types.js';

/** Mounted at /api/audit. Admin only: no other role has these routes in core/access.ts. */
export function auditRoutes(c: Container): Router {
  const r = Router();
  r.get('/', validate({ query: auditListQuery }), asyncHandler(async (req: Request, res: Response) => ok(res, await c.services.audit.list(req.query as unknown as AuditListQuery))));
  r.get('/actors', asyncHandler(async (_req: Request, res: Response) => ok(res, await c.services.audit.actors())));
  return r;
}
