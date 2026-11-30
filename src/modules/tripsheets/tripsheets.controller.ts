import type { Request, Response } from 'express';
import type { Container } from '../../container.js';
import { created, ok } from '../../core/http.js';
import type { AssignBody, RangeQuery, TripListQuery } from './tripsheets.schema.js';

export function createTripsheetsController(c: Container) {
  return {
    async list(req: Request, res: Response) {
      ok(res, await c.services.tripsheets.list(req.query as unknown as TripListQuery));
    },
    async vehicleTotals(_req: Request, res: Response) {
      ok(res, await c.services.tripsheets.vehicleTotals());
    },
    async unassigned(_req: Request, res: Response) {
      ok(res, await c.services.tripsheets.unassigned());
    },
    async byVehicle(req: Request, res: Response) {
      const { vehicleId } = req.params as unknown as { vehicleId: number };
      const { from, to } = req.query as RangeQuery;
      ok(res, await c.services.tripsheets.byVehicle(vehicleId, from, to));
    },
    async assign(req: Request, res: Response) {
      created(res, await c.services.tripsheets.assign(req.body as AssignBody));
    },
    async cancel(req: Request, res: Response) {
      const { id } = req.params as unknown as { id: number };
      ok(res, await c.services.tripsheets.cancel(id));
    },
  };
}
