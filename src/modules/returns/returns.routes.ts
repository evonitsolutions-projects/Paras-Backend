import { Router, type Request, type Response } from 'express';
import type { Container } from '../../container.js';
import { asyncHandler, ok } from '../../core/http.js';
import { validate } from '../../core/validate.js';
import { returnsListQuery } from './returns.schema.js';
import type { ReturnsListQuery } from './returns.types.js';

/** Mounted at /api/returns. Admin and manager only (core/access.ts); drivers return parcels through /api/driver. */
export function returnsRoutes(c: Container): Router {
  const r = Router();
  r.get('/', validate({ query: returnsListQuery }), asyncHandler(async (req: Request, res: Response) =>
    ok(res, await c.services.returns.list(req.query as unknown as Omit<ReturnsListQuery, 'parcelIds'>, req.user))));
  r.get('/drivers', asyncHandler(async (_req: Request, res: Response) => ok(res, await c.services.returns.drivers())));
  return r;
}
