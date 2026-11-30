import type { Request, Response } from 'express';
import type { Container } from '../../container.js';
import { created, ok } from '../../core/http.js';
import type { CalculateQuery, GiveSalaryBody, SalaryListQuery } from './salary.schema.js';

export function createSalaryController(c: Container) {
  const svc = c.services.salary;
  return {
    async calculate(req: Request, res: Response) {
      ok(res, await svc.calculate(req.query as unknown as CalculateQuery));
    },
    async give(req: Request, res: Response) {
      created(res, await svc.give(req.body as GiveSalaryBody));
    },
    async list(req: Request, res: Response) {
      ok(res, await svc.list(req.query as SalaryListQuery));
    },
  };
}
