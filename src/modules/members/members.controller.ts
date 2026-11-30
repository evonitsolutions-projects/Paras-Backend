import type { Request, Response } from 'express';
import type { Container } from '../../container.js';
import { created, noContent, ok } from '../../core/http.js';
import type { MemberBody } from './members.schema.js';

export function createMembersController(c: Container) {
  const id = (req: Request) => Number(req.params.id);
  return {
    async list(_req: Request, res: Response) { ok(res, await c.services.members.list()); },
    async get(req: Request, res: Response) { ok(res, await c.services.members.get(id(req))); },
    async create(req: Request, res: Response) { created(res, await c.services.members.create(req.body as MemberBody)); },
    async update(req: Request, res: Response) { ok(res, await c.services.members.update(id(req), req.body as MemberBody)); },
    async remove(req: Request, res: Response) { await c.services.members.remove(id(req)); noContent(res); },
  };
}
