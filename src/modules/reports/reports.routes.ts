import { Router } from 'express';
import type { Container } from '../../container.js';
import { asyncHandler } from '../../core/http.js';
import { validate } from '../../core/validate.js';
import { createReportsController } from './reports.controller.js';
import { destinationQuery, nameRangeQuery, rangeQuery, tripDetailParams } from './reports.schema.js';

/** Mounted at /api/reports behind requireAuth by app.ts. All reports are read-only GETs. */
export function reportsRoutes(c: Container): Router {
  const r = Router();
  const ctl = createReportsController(c);
  r.get('/daybook', validate({ query: rangeQuery }), asyncHandler(ctl.dayBook));
  r.get('/daybook/parcels', validate({ query: rangeQuery }), asyncHandler(ctl.dayBookParcels));
  r.get('/tripsheets', validate({ query: rangeQuery }), asyncHandler(ctl.tripsheets));
  r.get('/tripsheets/:vehicleId', validate({ params: tripDetailParams, query: rangeQuery }), asyncHandler(ctl.tripDetail));
  r.get('/individual', validate({ query: nameRangeQuery }), asyncHandler(ctl.individual));
  r.get('/destination', validate({ query: destinationQuery }), asyncHandler(ctl.destination));
  r.get('/new-destination', validate({ query: destinationQuery }), asyncHandler(ctl.newDestination));
  r.get('/cross', validate({ query: nameRangeQuery }), asyncHandler(ctl.cross));
  r.get('/cross/export', validate({ query: nameRangeQuery }), asyncHandler(ctl.crossExport));
  return r;
}
