import type { Request, Response } from 'express';
import type { Container } from '../../container.js';
import { ok } from '../../core/http.js';
import type { DestinationQuery, NameRangeQuery, RangeQuery } from './reports.schema.js';

export function createReportsController(c: Container) {
  const s = c.services.reports;
  const range = (req: Request) => req.query as unknown as RangeQuery;
  const named = (req: Request) => req.query as unknown as NameRangeQuery;
  const dest = (req: Request) => req.query as unknown as DestinationQuery;
  /** A manager's Day Book covers only the parcels they entered; everyone else who may call it sees all. */
  const ownParcelIds = async (req: Request) =>
    req.user?.role === 'manager' ? c.services.audit.createdIds('parcel', req.user.id) : undefined;
  return {
    async dayBook(req: Request, res: Response) {
      const { from, to } = range(req);
      ok(res, await s.dayBook(from, to, await ownParcelIds(req)));
    },
    async dayBookParcels(req: Request, res: Response) {
      const { from, to } = range(req);
      ok(res, await s.dayBookParcels(from, to, await ownParcelIds(req)));
    },
    async tripsheets(req: Request, res: Response) {
      const { from, to } = range(req);
      ok(res, await s.tripsheetSummaries(from, to));
    },
    async tripDetail(req: Request, res: Response) {
      const { vehicleId } = req.params as unknown as { vehicleId: number };
      const { from, to } = range(req);
      ok(res, await s.tripDetail(vehicleId, from, to));
    },
    async individual(req: Request, res: Response) {
      const { name, from, to } = named(req);
      ok(res, await s.individual(name, from, to));
    },
    async destination(req: Request, res: Response) {
      const { places, from, to } = dest(req);
      ok(res, await s.destination(places, from, to));
    },
    async newDestination(req: Request, res: Response) {
      const { places, from, to } = dest(req);
      ok(res, await s.newDestination(places, from, to));
    },
    async cross(req: Request, res: Response) {
      const { name, from, to } = named(req);
      ok(res, await s.cross(name, from, to));
    },
    async crossExport(req: Request, res: Response) {
      const { name, from, to } = named(req);
      const { filename, html } = await s.crossExport(name, from, to);
      res
        .status(200)
        .type('application/vnd.ms-excel')
        .set('Content-Disposition', `attachment; filename="${filename}"`)
        .send(html);
    },
  };
}
