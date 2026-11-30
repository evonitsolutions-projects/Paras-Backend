import { Router, type RequestHandler } from 'express';
import type { Container } from '../../container.js';
import { asyncHandler, idParams } from '../../core/http.js';
import { createUpload } from '../../core/upload.js';
import { validate } from '../../core/validate.js';
import { createEmployeesController, discardUploads } from './employees.controller.js';
import { employeeDocParams, employeeListQuery, employeeSchema } from './employees.schema.js';

function validateOrDiscard(schemas: Parameters<typeof validate>[0]): RequestHandler {
  const inner = validate(schemas);
  return (req, res, next) =>
    inner(req, res, (err?: unknown) => {
      if (err) discardUploads(req);
      next(err);
    });
}

/**
 * Mounted at /api/employees. Responses never include the legacy password column.
 *   GET /  (?from&to join date)   GET /:id   POST / (json or multipart: pan, licence files)
 *   PUT /:id (files optional, kept when absent)   DELETE /:id (cascade)   GET /:id/documents/:doc (pan|licence)
 */
export function employeesRoutes(c: Container): Router {
  const r = Router();
  const ctl = createEmployeesController(c);
  const upload = createUpload({ dir: c.env.UPLOAD_DIR, subdir: 'employees', maxBytes: c.env.MAX_UPLOAD_MB * 1024 * 1024 });
  const docs = upload.fields([{ name: 'pan', maxCount: 1 }, { name: 'licence', maxCount: 1 }]);

  r.get('/', validate({ query: employeeListQuery }), asyncHandler(ctl.list));
  r.post('/', docs, validateOrDiscard({ body: employeeSchema }), asyncHandler(ctl.create));
  r.get('/:id/documents/:doc', validate({ params: employeeDocParams }), asyncHandler(ctl.document));
  r.get('/:id', validate({ params: idParams }), asyncHandler(ctl.get));
  r.put('/:id', docs, validateOrDiscard({ params: idParams, body: employeeSchema }), asyncHandler(ctl.update));
  r.delete('/:id', validate({ params: idParams }), asyncHandler(ctl.remove));
  return r;
}
