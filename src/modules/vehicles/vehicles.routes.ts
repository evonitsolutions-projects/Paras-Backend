import { Router, type RequestHandler } from 'express';
import type { Container } from '../../container.js';
import { asyncHandler, idParams } from '../../core/http.js';
import { createUpload } from '../../core/upload.js';
import { validate } from '../../core/validate.js';
import { createVehiclesController, discardUploads } from './vehicles.controller.js';
import { docParams, vehicleFieldsSchema, vehicleListQuery, vehicleTypeSchema } from './vehicles.schema.js';

/** Runs `validate` and removes any files multer already stored when it fails. */
function validateOrDiscard(schemas: Parameters<typeof validate>[0]): RequestHandler {
  const inner = validate(schemas);
  return (req, res, next) =>
    inner(req, res, (err?: unknown) => {
      if (err) discardUploads(req);
      next(err);
    });
}

/**
 * Mounted at /api/vehicles.
 *   GET    /                 list (?from&to register date, ?availableStatus)
 *   GET    /available        vehicles with available_status 1 (tripsheet form)
 *   GET    /expiry           document expiry list (view_expiry)
 *   GET    /types            vehicle type list;  POST /types { name }
 *   GET    /:id              one vehicle
 *   POST   /                 multipart: fields + files rcBook, license, insurance, puc (all required)
 *   PUT    /:id              multipart: files optional (kept when absent)
 *   DELETE /:id
 *   GET    /:id/documents/:doc   authed download (rcBook|license|insurance|puc)
 */
export function vehiclesRoutes(c: Container): Router {
  const r = Router();
  const ctl = createVehiclesController(c);
  const upload = createUpload({ dir: c.env.UPLOAD_DIR, subdir: 'vehicles', maxBytes: c.env.MAX_UPLOAD_MB * 1024 * 1024 });
  const docs = upload.fields(['rcBook', 'license', 'insurance', 'puc'].map((name) => ({ name, maxCount: 1 })));

  r.get('/', validate({ query: vehicleListQuery }), asyncHandler(ctl.list));
  r.get('/available', asyncHandler(ctl.available));
  r.get('/expiry', asyncHandler(ctl.expiry));
  r.get('/types', asyncHandler(ctl.listTypes));
  r.post('/types', validate({ body: vehicleTypeSchema }), asyncHandler(ctl.createType));
  r.post('/', docs, validateOrDiscard({ body: vehicleFieldsSchema }), asyncHandler(ctl.create));
  r.get('/:id/documents/:doc', validate({ params: docParams }), asyncHandler(ctl.document));
  r.get('/:id', validate({ params: idParams }), asyncHandler(ctl.get));
  r.put('/:id', docs, validateOrDiscard({ params: idParams, body: vehicleFieldsSchema }), asyncHandler(ctl.update));
  r.delete('/:id', validate({ params: idParams }), asyncHandler(ctl.remove));
  return r;
}
