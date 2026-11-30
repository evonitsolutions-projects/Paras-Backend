import { Router } from 'express';
import type { Container } from '../../container.js';
import { asyncHandler } from '../../core/http.js';
import { validate } from '../../core/validate.js';
import { createSmsController } from './sms.controller.js';
import { batchesQuery, numbersQuery, sendSchema, smsListQuery } from './sms.schema.js';

/**
 * Mounted at /api/sms.
 *   POST /send      { target: groupId | 'all' | 'specific', message, parcelIds? } -> 201 { sent, delivered, failed, gatewayEnabled }
 *   GET  /          sent_sms rows, oldest first (?type=all|group|specific)
 *   GET  /batches   sends grouped by timestamp (?type=all|specific) for the "All SMS"/"Individual SMS" tabs
 *   GET  /numbers   from/to phones of one send (?type=all|specific&date=YYYY-MM-DD HH:mm:ss)
 */
export function smsRoutes(c: Container): Router {
  const r = Router();
  const ctl = createSmsController(c);
  r.post('/send', validate({ body: sendSchema }), asyncHandler(ctl.send));
  r.get('/', validate({ query: smsListQuery }), asyncHandler(ctl.list));
  r.get('/batches', validate({ query: batchesQuery }), asyncHandler(ctl.batches));
  r.get('/numbers', validate({ query: numbersQuery }), asyncHandler(ctl.numbers));
  return r;
}
