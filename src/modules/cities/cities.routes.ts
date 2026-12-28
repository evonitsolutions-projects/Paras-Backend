import { Router, type Request, type Response } from 'express';
import type { Container } from '../../container.js';
import { asyncHandler, created, idParams, noContent, ok } from '../../core/http.js';
import { validate } from '../../core/validate.js';
import { visibleStamps } from '../audit/audit.service.js';
import { citySchema, type CityBody } from './cities.schema.js';

/** Mounted at /api/cities (table city). GET /  POST /  PUT /:id  DELETE /:id */
export function citiesRoutes(c: Container): Router {
  const r = Router();
  const svc = c.services.cities;
  const id = (req: Request) => Number(req.params.id);
  r.get('/', asyncHandler(async (_req: Request, res: Response) => ok(res, visibleStamps(await svc.list(), _req.user?.role))));
  r.post('/', validate({ body: citySchema }), asyncHandler(async (req: Request, res: Response) => created(res, await svc.create(req.body as CityBody, req.user))));
  r.put('/:id', validate({ params: idParams, body: citySchema }), asyncHandler(async (req: Request, res: Response) => ok(res, await svc.update(id(req), req.body as CityBody, req.user))));
  r.delete('/:id', validate({ params: idParams }), asyncHandler(async (req: Request, res: Response) => { await svc.remove(id(req)); noContent(res); }));
  return r;
}
