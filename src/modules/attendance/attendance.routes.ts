import { Router } from 'express';
import type { Container } from '../../container.js';
import { asyncHandler } from '../../core/http.js';
import { validate } from '../../core/validate.js';
import { createAttendanceController } from './attendance.controller.js';
import { addAttendanceSchema, employeeIdParams, rangeQuery } from './attendance.schema.js';

/**
 * Mounted at /api/attendance.
 *   GET  /                      raw rows (?from&to)
 *   POST /                      { entries: [{ employeeId, status }] } -> 201, 409 when today already added
 *   GET  /summary               per-employee present/absent (?from&to, default month start..today)
 *   GET  /employee/:employeeId  one employee's rows + counts (?from&to)
 */
export function attendanceRoutes(c: Container): Router {
  const r = Router();
  const ctl = createAttendanceController(c);
  r.get('/', validate({ query: rangeQuery }), asyncHandler(ctl.list));
  r.post('/', validate({ body: addAttendanceSchema }), asyncHandler(ctl.add));
  r.get('/summary', validate({ query: rangeQuery }), asyncHandler(ctl.summary));
  r.get('/employee/:employeeId', validate({ params: employeeIdParams, query: rangeQuery }), asyncHandler(ctl.forEmployee));
  return r;
}
