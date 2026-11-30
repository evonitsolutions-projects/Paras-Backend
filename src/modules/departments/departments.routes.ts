import { Router, type Request, type Response } from 'express';
import type { Container } from '../../container.js';
import { asyncHandler, created, idParams, noContent, ok } from '../../core/http.js';
import { validate } from '../../core/validate.js';
import { departmentSchema, type DepartmentBody } from './departments.schema.js';

/** Mounted at /api/departments (table department). GET /  POST /  PUT /:id (rename)  DELETE /:id */
export function departmentsRoutes(c: Container): Router {
  const r = Router();
  const svc = c.services.departments;
  const id = (req: Request) => Number(req.params.id);
  r.get('/', asyncHandler(async (_req: Request, res: Response) => ok(res, await svc.list())));
  r.post('/', validate({ body: departmentSchema }), asyncHandler(async (req: Request, res: Response) => created(res, await svc.create(req.body as DepartmentBody))));
  r.put('/:id', validate({ params: idParams, body: departmentSchema }), asyncHandler(async (req: Request, res: Response) => ok(res, await svc.update(id(req), req.body as DepartmentBody))));
  r.delete('/:id', validate({ params: idParams }), asyncHandler(async (req: Request, res: Response) => { await svc.remove(id(req)); noContent(res); }));
  return r;
}
