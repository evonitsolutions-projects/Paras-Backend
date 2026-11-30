import fs from 'node:fs';
import path from 'node:path';
import type { Request, Response } from 'express';
import type { Container } from '../../container.js';
import { created, noContent, ok } from '../../core/http.js';
import { resolveDocumentPath, resolveUploadPath } from '../../core/upload.js';
import type { VehicleFieldsInput, VehicleListQuery } from './vehicles.schema.js';
import { DOC_KEYS, type DocKey, type UploadedDocs } from './vehicles.types.js';

const SUBDIR = 'vehicles';

/** Maps multer's `req.files` ({ rcBook: [file], ... }) to stored file names. */
export function uploadedDocs(req: Request): UploadedDocs {
  const files = (req.files ?? {}) as Record<string, Express.Multer.File[] | undefined>;
  const out: UploadedDocs = {};
  for (const k of DOC_KEYS) {
    const f = files[k]?.[0];
    if (f) out[k] = f.filename;
  }
  return out;
}

/** Deletes uploaded files (best effort); used when a request fails after multer stored them. */
export function discardUploads(req: Request): void {
  const files = (req.files ?? {}) as Record<string, Express.Multer.File[] | undefined>;
  for (const list of Object.values(files)) for (const f of list ?? []) fs.promises.unlink(f.path).catch(() => undefined);
}

export function createVehiclesController(c: Container) {
  const svc = c.services.vehicles;
  const removeFiles = (names: string[]) => {
    for (const n of names) {
      try {
        // legacy ./uploads/... values are not ours to delete: resolveUploadPath rejects them
        fs.promises.unlink(resolveUploadPath(c.env.UPLOAD_DIR, SUBDIR, n)).catch(() => undefined);
      } catch {
        /* skip */
      }
    }
  };
  return {
    async list(req: Request, res: Response) {
      ok(res, await svc.list(req.query as VehicleListQuery));
    },
    async available(_req: Request, res: Response) {
      ok(res, await svc.available());
    },
    async expiry(_req: Request, res: Response) {
      ok(res, await svc.expiry());
    },
    async get(req: Request, res: Response) {
      ok(res, await svc.get((req.params as unknown as { id: number }).id));
    },
    async create(req: Request, res: Response) {
      try {
        created(res, await svc.create(req.body as VehicleFieldsInput, uploadedDocs(req)));
      } catch (err) {
        discardUploads(req);
        throw err;
      }
    },
    async update(req: Request, res: Response) {
      try {
        const { vehicle, replaced } = await svc.update((req.params as unknown as { id: number }).id, req.body as VehicleFieldsInput, uploadedDocs(req));
        removeFiles(replaced);
        ok(res, vehicle);
      } catch (err) {
        discardUploads(req);
        throw err;
      }
    },
    async remove(req: Request, res: Response) {
      await svc.remove((req.params as unknown as { id: number }).id);
      noContent(res);
    },
    async listTypes(_req: Request, res: Response) {
      ok(res, await svc.listTypes());
    },
    async createType(req: Request, res: Response) {
      created(res, await svc.createType((req.body as { name: string }).name));
    },
    async document(req: Request, res: Response) {
      const { id, doc } = req.params as unknown as { id: number; doc: DocKey };
      const file = await svc.documentFile(id, doc);
      res.download(resolveDocumentPath(c.env.UPLOAD_DIR, c.env.LEGACY_UPLOAD_ROOT, SUBDIR, file), `${doc}${path.extname(file)}`);
    },
  };
}
