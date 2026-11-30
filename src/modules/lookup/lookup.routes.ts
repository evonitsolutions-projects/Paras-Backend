import { Router, type Request, type Response } from 'express';
import type { Container } from '../../container.js';
import { asyncHandler, ok } from '../../core/http.js';
import { validate } from '../../core/validate.js';
import { lookupQuery, type LookupQuery } from './lookup.schema.js';

/**
 * Mounted at /api/lookup. Autocomplete, `?q=` (optional, max 100 chars), max 20 results, [{ value, label }].
 *   GET /customers (name or phone)  GET /cities  GET /materials  GET /vehicle-types
 */
export function lookupRoutes(c: Container): Router {
  const r = Router();
  const svc = c.services.lookup;
  const route = (path: string, fn: (q: string) => Promise<unknown>) =>
    r.get(path, validate({ query: lookupQuery }), asyncHandler(async (req: Request, res: Response) => ok(res, await fn((req.query as unknown as LookupQuery).q))));
  route('/customers', (q) => svc.customers(q));
  route('/cities', (q) => svc.cities(q));
  route('/materials', (q) => svc.materials(q));
  route('/vehicle-types', (q) => svc.vehicleTypes(q));
  return r;
}
