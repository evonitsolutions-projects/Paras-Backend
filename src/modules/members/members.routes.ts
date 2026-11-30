import { Router } from 'express';
import type { Container } from '../../container.js';
import { asyncHandler, idParams } from '../../core/http.js';
import { validate } from '../../core/validate.js';
import { createMembersController } from './members.controller.js';
import { memberSchema } from './members.schema.js';

/**
 * Mounted at /api/members (customers, table add_customer).
 *   GET /  GET /:id  POST /  PUT /:id  DELETE /:id
 */
export function membersRoutes(c: Container): Router {
  const r = Router();
  const ctl = createMembersController(c);
  r.get('/', asyncHandler(ctl.list));
  r.get('/:id', validate({ params: idParams }), asyncHandler(ctl.get));
  r.post('/', validate({ body: memberSchema }), asyncHandler(ctl.create));
  r.put('/:id', validate({ params: idParams, body: memberSchema }), asyncHandler(ctl.update));
  r.delete('/:id', validate({ params: idParams }), asyncHandler(ctl.remove));
  return r;
}
