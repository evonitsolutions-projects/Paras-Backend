import { Router, type Request, type Response } from 'express';
import type { Container } from '../../container.js';
import { asyncHandler, created, idParams, noContent, ok } from '../../core/http.js';
import { validate } from '../../core/validate.js';
import { visibleStamps } from '../audit/audit.service.js';
import { materialSchema, type MaterialBody } from './materials.schema.js';

/** Mounted at /api/materials (table add_material). GET /  POST /  DELETE /:id (PHP has no edit). */
export function materialsRoutes(c: Container): Router {
  const r = Router();
  const svc = c.services.materials;
  r.get('/', asyncHandler(async (_req: Request, res: Response) => ok(res, visibleStamps(await svc.list(), _req.user?.role))));
  r.post('/', validate({ body: materialSchema }), asyncHandler(async (req: Request, res: Response) => created(res, await svc.create(req.body as MaterialBody, req.user))));
  r.put('/:id', validate({ params: idParams, body: materialSchema }), asyncHandler(async (req: Request, res: Response) => ok(res, await svc.update(Number(req.params.id), req.body as MaterialBody, req.user))));
  r.delete('/:id', validate({ params: idParams }), asyncHandler(async (req: Request, res: Response) => { await svc.remove(Number(req.params.id)); noContent(res); }));
  return r;
}
