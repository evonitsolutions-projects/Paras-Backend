import { Router } from 'express';
import type { Container } from '../../container.js';
import { asyncHandler } from '../../core/http.js';
import { validate } from '../../core/validate.js';
import { createSalaryController } from './salary.controller.js';
import { calculateQuery, giveSalarySchema, salaryListQuery } from './salary.schema.js';

/**
 * Mounted at /api/salary.
 *   GET  /calculate?employeeId&from&to   preview (present, absent, advances, total)
 *   POST /                               { employeeId, from, to } -> 201 (server recomputes the total)
 *   GET  /                               salary details (?from&to on given_date)
 */
export function salaryRoutes(c: Container): Router {
  const r = Router();
  const ctl = createSalaryController(c);
  r.get('/calculate', validate({ query: calculateQuery }), asyncHandler(ctl.calculate));
  r.post('/', validate({ body: giveSalarySchema }), asyncHandler(ctl.give));
  r.get('/', validate({ query: salaryListQuery }), asyncHandler(ctl.list));
  return r;
}
