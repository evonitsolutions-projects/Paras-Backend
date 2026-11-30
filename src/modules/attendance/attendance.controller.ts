import type { Request, Response } from 'express';
import type { Container } from '../../container.js';
import { created, ok } from '../../core/http.js';
import type { AddAttendanceBody, RangeQuery } from './attendance.schema.js';

export function createAttendanceController(c: Container) {
  const svc = c.services.attendance;
  return {
    async list(req: Request, res: Response) {
      ok(res, await svc.list(req.query as RangeQuery));
    },
    async add(req: Request, res: Response) {
      created(res, await svc.add(req.body as AddAttendanceBody));
    },
    async summary(req: Request, res: Response) {
      ok(res, await svc.summary(req.query as RangeQuery));
    },
    async forEmployee(req: Request, res: Response) {
      ok(res, await svc.forEmployee((req.params as unknown as { employeeId: number }).employeeId, req.query as RangeQuery));
    },
  };
}
