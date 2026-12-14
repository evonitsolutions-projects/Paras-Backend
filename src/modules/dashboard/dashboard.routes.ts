import { Router, type Request, type Response } from 'express';
import type { Container } from '../../container.js';
import { asyncHandler, ok } from '../../core/http.js';

/**
 * Mounted at /api/dashboard.
 *   GET /        -> { parcels, staff, vehicles, customers }  (home.php tile counts)
 *   GET /expiry  -> ExpiryRow[]  (view_expiry: every vehicle with the four document expiry dates + files)
 *   GET /today   -> { date, tripsToday, lrLoaded, lrWaiting }  (mobile home; all roles incl. trip_assigner)
 */
export function dashboardRoutes(c: Container): Router {
  const r = Router();
  r.get('/', asyncHandler(async (_req: Request, res: Response) => ok(res, await c.services.dashboard.counts())));
  r.get('/today', asyncHandler(async (_req: Request, res: Response) => ok(res, await c.services.dashboard.today())));
  r.get('/expiry', asyncHandler(async (_req: Request, res: Response) => ok(res, await c.services.dashboard.expiry())));
  return r;
}
