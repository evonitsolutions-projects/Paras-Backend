import { Router } from 'express';
import type { Container } from '../../container.js';
import { asyncHandler, idParams } from '../../core/http.js';
import { validate } from '../../core/validate.js';
import { createTripsheetsController } from './tripsheets.controller.js';
import { assignSchema, rangeQuery, tripPagination, vehicleParams } from './tripsheets.schema.js';

/** Mounted at /api/tripsheets behind requireAuth by app.ts. */
export function tripsheetsRoutes(c: Container): Router {
  const r = Router();
  const ctl = createTripsheetsController(c);
  r.get('/', validate({ query: tripPagination.schema }), asyncHandler(ctl.list));
  r.post('/', validate({ body: assignSchema }), asyncHandler(ctl.assign));
  r.get('/vehicles', asyncHandler(ctl.vehicleTotals));
  r.get('/unassigned', asyncHandler(ctl.unassigned));
  r.get('/vehicle/:vehicleId', validate({ params: vehicleParams, query: rangeQuery }), asyncHandler(ctl.byVehicle));
  /** Cancel = delete the row and put the parcel back to unassigned. */
  r.delete('/:id', validate({ params: idParams }), asyncHandler(ctl.cancel));
  return r;
}
