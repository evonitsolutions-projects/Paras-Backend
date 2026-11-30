import { Router, type Request, type Response } from 'express';
import type { Container } from '../../container.js';
import { asyncHandler, created, idParams, noContent, ok } from '../../core/http.js';
import { validate } from '../../core/validate.js';
import { materialSchema, type MaterialBody } from './materials.schema.js';

/** Mounted at /api/materials (table add_material). GET /  POST /  DELETE /:id (PHP has no edit). */
export function materialsRoutes(c: Container): Router {
  const r = Router();
  const svc = c.services.materials;
  r.get('/', asyncHandler(async (_req: Request, res: Response) => ok(res, await svc.list())));
  r.post('/', validate({ body: materialSchema }), asyncHandler(async (req: Request, res: Response) => created(res, await svc.create(req.body as MaterialBody))));
  r.delete('/:id', validate({ params: idParams }), asyncHandler(async (req: Request, res: Response) => { await svc.remove(Number(req.params.id)); noContent(res); }));
  return r;
}
