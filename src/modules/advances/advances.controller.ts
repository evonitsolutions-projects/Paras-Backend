import type { Request, Response } from 'express';
import type { Container } from '../../container.js';
import { created, ok } from '../../core/http.js';
import type { AdvanceBody, AdvanceListQuery } from './advances.schema.js';

export function createAdvancesController(c: Container) {
  const svc = c.services.advances;
  return {
    async list(req: Request, res: Response) {
      ok(res, await svc.list((req.query as AdvanceListQuery).status));
    },
    async give(req: Request, res: Response) {
      created(res, await svc.give(req.body as AdvanceBody));
    },
    async accept(req: Request, res: Response) {
      ok(res, await svc.accept((req.params as unknown as { employeeId: number }).employeeId));
    },
  };
}
