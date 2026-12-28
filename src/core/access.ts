import type { RequestHandler } from 'express';
import { ForbiddenError } from './errors.js';

/**
 * Everything a `trip_assigner` (mobile app user) may call, as "METHOD /path" relative to /api.
 * Exact, case-sensitive match on the method and path (one trailing slash ignored); anything else is 403.
 * Matching fails closed: Express routes paths case-insensitively, so `/api/DASHBOARD` would reach a handler,
 * but it is not in this list and is refused.
 */
export const TRIP_ASSIGNER_ALLOWED: ReadonlySet<string> = new Set([
  'GET /auth/me',
  'POST /auth/logout',
  'GET /dashboard/today',
  'GET /tripsheets/unassigned',
  'GET /tripsheets/drivers',
  'GET /tripsheets/employees',
  'GET /vehicles/available',
  'POST /tripsheets',
  'POST /auth/change-password',
  'GET /tripsheets/trips',
  'PUT /tripsheets/trip',
  'GET /cities',
  'POST /cities',
]);

/**
 * Allowed routes with an id segment. The id must be all digits (anchored, case-sensitive), so
 * `DELETE /tripsheets/trips` or `DELETE /tripsheets/1/x` stay refused.
 */
export const TRIP_ASSIGNER_ALLOWED_PATTERNS: ReadonlyArray<{ method: string; path: RegExp; label: string }> = [
  { method: 'DELETE', path: /^\/tripsheets\/[0-9]+$/, label: 'DELETE /tripsheets/:id' },
  // The mobile app's parcel details screen: reading one parcel only (no list, create, change or delete).
  { method: 'GET', path: /^\/parcels\/[0-9]+$/, label: 'GET /parcels/:id' },
];

/** A driver (driver app): its own session, plus the delivery routes of /api/driver. */
export const DRIVER_ALLOWED: ReadonlySet<string> = new Set([
  'GET /auth/me',
  'POST /auth/logout',
  'POST /auth/change-password',
  'GET /driver/me',
  'GET /driver/dashboard',
  'GET /driver/parcels',
]);

/** Driver routes with an id segment (digits only, anchored). */
export const DRIVER_ALLOWED_PATTERNS: ReadonlyArray<{ method: string; path: RegExp; label: string }> = [
  { method: 'GET', path: /^\/driver\/parcels\/[0-9]+$/, label: 'GET /driver/parcels/:id' },
  { method: 'POST', path: /^\/driver\/parcels\/[0-9]+\/payments$/, label: 'POST /driver/parcels/:id/payments' },
  { method: 'POST', path: /^\/driver\/parcels\/[0-9]+\/return$/, label: 'POST /driver/parcels/:id/return' },
  { method: 'GET', path: /^\/driver\/payments\/[0-9]+\/screenshot$/, label: 'GET /driver/payments/:id/screenshot' },
];

/**
 * A manager (web app): parcels and the Day Book report, plus the lookups the parcel form needs. The parcel and Day Book
 * services narrow every result to the parcels that manager entered. No tripsheets, vehicles, HR, SMS, other reports or audit log.
 */
export const MANAGER_ALLOWED: ReadonlySet<string> = new Set([
  'GET /auth/me',
  'POST /auth/logout',
  'POST /auth/change-password',
  'GET /parcels',
  'POST /parcels',
  'GET /members',
  'POST /members',
  'GET /materials',
  'POST /materials',
  'GET /cities',
  'POST /cities',
  'GET /reports/daybook',
  'GET /reports/daybook/parcels',
  'GET /returns',
  'GET /returns/drivers',
]);

/** Manager routes with an id segment (digits only, anchored). */
export const MANAGER_ALLOWED_PATTERNS: ReadonlyArray<{ method: string; path: RegExp; label: string }> = [
  { method: 'GET', path: /^\/parcels\/[0-9]+$/, label: 'GET /parcels/:id' },
  { method: 'PUT', path: /^\/parcels\/[0-9]+$/, label: 'PUT /parcels/:id' },
  { method: 'DELETE', path: /^\/parcels\/[0-9]+$/, label: 'DELETE /parcels/:id' },
  // Shared with every manager: any manager may add and edit, nobody but an admin deletes.
  { method: 'PUT', path: /^\/cities\/[0-9]+$/, label: 'PUT /cities/:id' },
  { method: 'GET', path: /^\/members\/[0-9]+$/, label: 'GET /members/:id' },
  { method: 'PUT', path: /^\/members\/[0-9]+$/, label: 'PUT /members/:id' },
  { method: 'PUT', path: /^\/materials\/[0-9]+$/, label: 'PUT /materials/:id' },
];

const forbidden = () => new ForbiddenError('You do not have permission to do this.');

/**
 * Role-based allow-list. Mount on the /api router right after requireAuth (it needs req.user):
 * `admin` passes through unchanged; `trip_assigner` only reaches TRIP_ASSIGNER_ALLOWED. A role with no rule is
 * refused, so a new role gets no access until it is added here.
 */
export const authorizeRole: RequestHandler = (req, _res, next) => {
  const role = req.user?.role;
  if (role === 'admin') return next();
  const path = req.path.length > 1 && req.path.endsWith('/') ? req.path.slice(0, -1) : req.path;
  if (role === 'driver') {
    if (DRIVER_ALLOWED.has(`${req.method} ${path}`)) return next();
    if (DRIVER_ALLOWED_PATTERNS.some((p) => p.method === req.method && p.path.test(path))) return next();
  }
  if (role === 'manager') {
    if (MANAGER_ALLOWED.has(`${req.method} ${path}`)) return next();
    if (MANAGER_ALLOWED_PATTERNS.some((p) => p.method === req.method && p.path.test(path))) return next();
  }
  if (role === 'trip_assigner') {
    if (TRIP_ASSIGNER_ALLOWED.has(`${req.method} ${path}`)) return next();
    if (TRIP_ASSIGNER_ALLOWED_PATTERNS.some((p) => p.method === req.method && p.path.test(path))) return next();
  }
  next(forbidden());
};
