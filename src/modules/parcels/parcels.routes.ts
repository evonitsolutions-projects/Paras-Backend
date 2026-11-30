import { Router } from 'express';
import type { Container } from '../../container.js';
import { asyncHandler, idParams } from '../../core/http.js';
import { validate } from '../../core/validate.js';
import { createParcelsController } from './parcels.controller.js';
import { parcelListQuery, parcelSchema } from './parcels.schema.js';

/** Mounted at /api/parcels behind requireAuth by app.ts. */
export function parcelsRoutes(c: Container): Router {
  const r = Router();
  const ctl = createParcelsController(c);
  r.get('/', validate({ query: parcelListQuery }), asyncHandler(ctl.list));
  r.post('/', validate({ body: parcelSchema }), asyncHandler(ctl.create));
  r.get('/:id', validate({ params: idParams }), asyncHandler(ctl.get));
  r.put('/:id', validate({ params: idParams, body: parcelSchema }), asyncHandler(ctl.update));
  r.delete('/:id', validate({ params: idParams }), asyncHandler(ctl.remove));
  return r;
}
