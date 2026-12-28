import { Router } from 'express';
import type { Container } from '../../container.js';
import { asyncHandler, idParams } from '../../core/http.js';
import { validate } from '../../core/validate.js';
import { createTripsheetsController } from './tripsheets.controller.js';
import { assignSchema, tripPagination, tripsQuery, tripUpdateSchema, vehicleParams, rangeQuery, nameSearchQuery, employeesQuery } from './tripsheets.schema.js';

/** Mounted at /api/tripsheets behind requireAuth by app.ts. */
export function tripsheetsRoutes(c: Container): Router {
  const r = Router();
  const ctl = createTripsheetsController(c);
  r.get('/', validate({ query: tripPagination.schema }), asyncHandler(ctl.list));
  r.post('/', validate({ body: assignSchema }), asyncHandler(ctl.assign));
  /** Mobile trip review: trips grouped by vehicle + assigned date (default last 7 days, max 31). */
  r.get('/trips', validate({ query: tripsQuery }), asyncHandler(ctl.trips));
  /** Edit the shared fields of one trip (all rows of vehicleId + assignedDate) in one transaction. */
  r.put('/trip', validate({ body: tripUpdateSchema }), asyncHandler(ctl.updateTrip));
  r.get('/vehicles', asyncHandler(ctl.vehicleTotals));
  r.get('/unassigned', asyncHandler(ctl.unassigned));
  /** Drivers for the trip form's picker (so driverName matches the employee and the driver app finds the trip). */
  r.get('/drivers', validate({ query: nameSearchQuery }), asyncHandler(ctl.drivers));
  r.get('/employees', validate({ query: employeesQuery }), asyncHandler(ctl.employees));
  r.get('/vehicle/:vehicleId', validate({ params: vehicleParams, query: rangeQuery }), asyncHandler(ctl.byVehicle));
  /** Cancel = delete the row and put the parcel back to unassigned. */
  r.delete('/:id', validate({ params: idParams }), asyncHandler(ctl.cancel));
  return r;
}
