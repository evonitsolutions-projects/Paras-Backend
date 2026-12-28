import fs from 'node:fs';
import type { Request, Response } from 'express';
import type { Container } from '../../container.js';
import { UnauthorizedError } from '../../core/errors.js';
import { created, ok } from '../../core/http.js';
import type { DriverRangeQuery, PaymentBody, ReturnBody } from './driver.schema.js';

const user = (req: Request) => {
  if (!req.user) throw new UnauthorizedError();
  return req.user;
};

/** Deletes an uploaded file that was not kept (best effort). */
export function discardUpload(req: Request): void {
  if (req.file?.path) fs.unlink(req.file.path, () => undefined);
}

export function createDriverController(c: Container) {
  const svc = () => c.services.driver;
  return {
    async me(req: Request, res: Response) {
      ok(res, await svc().profile(user(req).id));
    },
    async dashboard(req: Request, res: Response) {
      ok(res, await svc().dashboard(user(req).id));
    },
    async parcels(req: Request, res: Response) {
      ok(res, await svc().parcels(user(req).id, req.query as unknown as DriverRangeQuery));
    },
    async parcel(req: Request, res: Response) {
      const { id } = req.params as unknown as { id: number };
      ok(res, await svc().parcel(user(req).id, id));
    },
    async collect(req: Request, res: Response) {
      const { id } = req.params as unknown as { id: number };
      try {
        created(res, await svc().collect(user(req).id, id, req.body as PaymentBody, req.file?.filename ?? null));
      } catch (err) {
        discardUpload(req);
        throw err;
      }
    },
    async returnParcel(req: Request, res: Response) {
      const { id } = req.params as unknown as { id: number };
      created(res, await svc().returnParcel(user(req).id, id, req.body as ReturnBody));
    },
    async screenshot(req: Request, res: Response) {
      const { id } = req.params as unknown as { id: number };
      res.sendFile(await svc().screenshotPath(user(req), id));
    },
  };
}
