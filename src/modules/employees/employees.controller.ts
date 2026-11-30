import fs from 'node:fs';
import path from 'node:path';
import type { Request, Response } from 'express';
import type { Container } from '../../container.js';
import { created, noContent, ok } from '../../core/http.js';
import { resolveDocumentPath, resolveUploadPath } from '../../core/upload.js';
import type { EmployeeBody } from './employees.schema.js';
import { EMPLOYEE_DOC_KEYS, type EmployeeDocKey, type EmployeeFilter, type UploadedEmployeeDocs } from './employees.types.js';

const SUBDIR = 'employees';
type Files = Record<string, Express.Multer.File[] | undefined>;

export function uploadedDocs(req: Request): UploadedEmployeeDocs {
  const files = (req.files ?? {}) as Files;
  const out: UploadedEmployeeDocs = {};
  for (const k of EMPLOYEE_DOC_KEYS) {
    const f = files[k]?.[0];
    if (f) out[k] = f.filename;
  }
  return out;
}

export function discardUploads(req: Request): void {
  for (const list of Object.values((req.files ?? {}) as Files)) for (const f of list ?? []) fs.promises.unlink(f.path).catch(() => undefined);
}

export function createEmployeesController(c: Container) {
  const svc = c.services.employees;
  const idOf = (req: Request) => (req.params as unknown as { id: number }).id;
  return {
    async list(req: Request, res: Response) {
      ok(res, await svc.list(req.query as EmployeeFilter));
    },
    async get(req: Request, res: Response) {
      ok(res, await svc.get(idOf(req)));
    },
    async create(req: Request, res: Response) {
      try {
        created(res, await svc.create(req.body as EmployeeBody, uploadedDocs(req)));
      } catch (err) {
        discardUploads(req);
        throw err;
      }
    },
    async update(req: Request, res: Response) {
      try {
        const { employee, replaced } = await svc.update(idOf(req), req.body as EmployeeBody, uploadedDocs(req));
        for (const n of replaced) {
          try {
            // legacy ./uploads/... values are not ours to delete: resolveUploadPath rejects them
            fs.promises.unlink(resolveUploadPath(c.env.UPLOAD_DIR, SUBDIR, n)).catch(() => undefined);
          } catch {
            /* skip */
          }
        }
        ok(res, employee);
      } catch (err) {
        discardUploads(req);
        throw err;
      }
    },
    async remove(req: Request, res: Response) {
      await svc.remove(idOf(req));
      noContent(res);
    },
    async document(req: Request, res: Response) {
      const { id, doc } = req.params as unknown as { id: number; doc: EmployeeDocKey };
      const file = await svc.documentFile(id, doc);
      res.download(resolveDocumentPath(c.env.UPLOAD_DIR, c.env.LEGACY_UPLOAD_ROOT, SUBDIR, file), `${doc}${path.extname(file)}`);
    },
  };
}
