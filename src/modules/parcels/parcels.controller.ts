import type { Request, Response } from 'express';
import type { Container } from '../../container.js';
import { created, noContent, ok } from '../../core/http.js';
import type { ParcelBody } from './parcels.schema.js';
import type { ParcelListQuery } from './parcels.types.js';

export function createParcelsController(c: Container) {
  const idOf = (req: Request) => (req.params as unknown as { id: number }).id;
  return {
    async list(req: Request, res: Response) {
      ok(res, await c.services.parcels.list(req.query as unknown as ParcelListQuery, req.user));
    },
    async get(req: Request, res: Response) {
      ok(res, await c.services.parcels.get(idOf(req), req.user));
    },
    async create(req: Request, res: Response) {
      created(res, await c.services.parcels.create(req.body as ParcelBody, req.user));
    },
    async update(req: Request, res: Response) {
      ok(res, await c.services.parcels.update(idOf(req), req.body as ParcelBody, req.user));
    },
    async remove(req: Request, res: Response) {
      await c.services.parcels.remove(idOf(req), req.user);
      noContent(res);
    },
  };
}
