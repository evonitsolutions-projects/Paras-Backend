import { Router, type Request, type Response } from 'express';
import type { Container } from '../../container.js';
import { asyncHandler, created, idParams, noContent, ok } from '../../core/http.js';
import { validate } from '../../core/validate.js';
import { addMembersSchema, createGroupSchema, memberParams, updateGroupSchema, type AddMembersBody, type GroupBody } from './groups.schema.js';

/**
 * Mounted at /api/groups (create_group + customer membership).
 *   GET /  GET /:id  POST /  PUT /:id  DELETE /:id
 *   GET /:id/members -> number[] (customer ids)   POST /:id/members { customerIds } -> { added }
 *   DELETE /:id/members/:customerId
 */
export function groupsRoutes(c: Container): Router {
  const r = Router();
  const svc = c.services.groups;
  const id = (req: Request) => Number(req.params.id);
  r.get('/', asyncHandler(async (_req: Request, res: Response) => ok(res, await svc.list())));
  r.get('/:id', validate({ params: idParams }), asyncHandler(async (req: Request, res: Response) => ok(res, await svc.get(id(req)))));
  r.post('/', validate({ body: createGroupSchema }), asyncHandler(async (req: Request, res: Response) => created(res, await svc.create(req.body as GroupBody))));
  r.put('/:id', validate({ params: idParams, body: updateGroupSchema }), asyncHandler(async (req: Request, res: Response) => ok(res, await svc.update(id(req), req.body as GroupBody))));
  r.delete('/:id', validate({ params: idParams }), asyncHandler(async (req: Request, res: Response) => { await svc.remove(id(req)); noContent(res); }));
  r.get('/:id/members', validate({ params: idParams }), asyncHandler(async (req: Request, res: Response) => ok(res, await svc.memberIds(id(req)))));
  r.post('/:id/members', validate({ params: idParams, body: addMembersSchema }), asyncHandler(async (req: Request, res: Response) => ok(res, await svc.addMembers(id(req), (req.body as AddMembersBody).customerIds))));
  r.delete('/:id/members/:customerId', validate({ params: memberParams }), asyncHandler(async (req: Request, res: Response) => { await svc.removeMember(id(req), Number(req.params.customerId)); noContent(res); }));
  return r;
}
