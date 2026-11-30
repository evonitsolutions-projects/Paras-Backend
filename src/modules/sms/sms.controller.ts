import type { Request, Response } from 'express';
import type { Container } from '../../container.js';
import { created, ok } from '../../core/http.js';
import type { SendBody, SmsListQuery } from './sms.schema.js';

export function createSmsController(c: Container) {
  const svc = c.services.sms;
  return {
    async send(req: Request, res: Response) {
      created(res, await svc.send(req.body as SendBody));
    },
    async list(req: Request, res: Response) {
      ok(res, await svc.list((req.query as SmsListQuery).type));
    },
    async batches(req: Request, res: Response) {
      ok(res, await svc.batches((req.query as unknown as { type: 'all' | 'specific' }).type));
    },
    async numbers(req: Request, res: Response) {
      const q = req.query as unknown as { type: 'all' | 'specific'; date: string };
      ok(res, await svc.numbers(q.type, q.date));
    },
  };
}
