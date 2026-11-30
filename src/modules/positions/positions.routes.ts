import { Router, type Request, type Response } from 'express';
import type { Container } from '../../container.js';
import { asyncHandler, created, idParams, noContent, ok } from '../../core/http.js';
import { validate } from '../../core/validate.js';
import { positionSchema, type PositionBody } from './positions.schema.js';

/** Mounted at /api/positions (table position). GET /  POST /  PUT /:id  DELETE /:id */
export function positionsRoutes(c: Container): Router {
  const r = Router();
  const svc = c.services.positions;
  const id = (req: Request) => Number(req.params.id);
  r.get('/', asyncHandler(async (_req: Request, res: Response) => ok(res, await svc.list())));
  r.post('/', validate({ body: positionSchema }), asyncHandler(async (req: Request, res: Response) => created(res, await svc.create(req.body as PositionBody))));
  r.put('/:id', validate({ params: idParams, body: positionSchema }), asyncHandler(async (req: Request, res: Response) => ok(res, await svc.update(id(req), req.body as PositionBody))));
  r.delete('/:id', validate({ params: idParams }), asyncHandler(async (req: Request, res: Response) => { await svc.remove(id(req)); noContent(res); }));
  return r;
}
