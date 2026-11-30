import { Router } from 'express';
import type { Container } from '../../container.js';
import { asyncHandler } from '../../core/http.js';
import { validate } from '../../core/validate.js';
import { createAdvancesController } from './advances.controller.js';
import { acceptParams, advanceListQuery, advanceSchema } from './advances.schema.js';

/**
 * Mounted at /api/advances.
 *   GET  /                              list (?status=0 not returned | 1 returned)
 *   POST /                              { employeeId, amount, purpose } -> 201
 *   POST /employees/:employeeId/accept  mark ALL of the employee's advances returned (PHP)
 */
export function advancesRoutes(c: Container): Router {
  const r = Router();
  const ctl = createAdvancesController(c);
  r.get('/', validate({ query: advanceListQuery }), asyncHandler(ctl.list));
  r.post('/', validate({ body: advanceSchema }), asyncHandler(ctl.give));
  r.post('/employees/:employeeId/accept', validate({ params: acceptParams }), asyncHandler(ctl.accept));
  return r;
}
