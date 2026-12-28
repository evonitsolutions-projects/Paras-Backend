import { Router, type RequestHandler } from 'express';
import type { Container } from '../../container.js';
import { asyncHandler } from '../../core/http.js';
import { createUpload, type AllowedFileType } from '../../core/upload.js';
import { validate } from '../../core/validate.js';
import { createDriverController, discardUpload } from './driver.controller.js';
import { driverRangeQuery, parcelParams, paymentParams, paymentSchema, returnSchema } from './driver.schema.js';

/** UPI screenshots are images only. */
const IMAGE_TYPES: readonly AllowedFileType[] = [
  { ext: '.jpg', mime: 'image/jpeg' },
  { ext: '.jpeg', mime: 'image/jpeg' },
  { ext: '.png', mime: 'image/png' },
];

function validateOrDiscard(schemas: Parameters<typeof validate>[0]): RequestHandler {
  const inner = validate(schemas);
  return (req, res, next) =>
    inner(req, res, (err?: unknown) => {
      if (err) discardUpload(req);
      next(err);
    });
}

/**
 * Mounted at /api/driver (drivers reach exactly these routes, see core/access.ts).
 *   GET /me   GET /dashboard   GET /parcels (?from&to&status)   GET /parcels/:id
 *   POST /parcels/:id/payments (multipart: mode, amount, transactionNo, screenshot)
 *   POST /parcels/:id/return (json: reason, note)
 *   GET /payments/:id/screenshot
 */
export function driverRoutes(c: Container): Router {
  const r = Router();
  const ctl = createDriverController(c);
  const upload = createUpload({ dir: c.env.UPLOAD_DIR, subdir: 'payments', maxBytes: c.env.MAX_UPLOAD_MB * 1024 * 1024, allowed: IMAGE_TYPES, maxFiles: 1 });

  r.get('/me', asyncHandler(ctl.me));
  r.get('/dashboard', asyncHandler(ctl.dashboard));
  r.get('/parcels', validate({ query: driverRangeQuery }), asyncHandler(ctl.parcels));
  r.get('/parcels/:id', validate({ params: parcelParams }), asyncHandler(ctl.parcel));
  r.post('/parcels/:id/payments', upload.single('screenshot'), validateOrDiscard({ params: parcelParams, body: paymentSchema }), asyncHandler(ctl.collect));
  r.post('/parcels/:id/return', validate({ params: parcelParams, body: returnSchema }), asyncHandler(ctl.returnParcel));
  r.get('/payments/:id/screenshot', validate({ params: paymentParams }), asyncHandler(ctl.screenshot));
  return r;
}
