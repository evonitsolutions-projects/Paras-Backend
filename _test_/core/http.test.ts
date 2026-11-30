import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { pino } from 'pino';
import { ConflictError, NotFoundError, UnauthorizedError, ValidationError } from '../../src/core/errors.js';
import { asyncHandler, created, noContent, ok, parseId } from '../../src/core/http.js';
import { errorHandler, notFound } from '../../src/core/middleware.js';

const silent = pino({ level: 'silent' });

function appWith(register: (app: express.Express) => void) {
  const app = express();
  app.use(express.json());
  register(app);
  app.use(notFound);
  app.use(errorHandler(silent));
  return app;
}

describe('http helpers + error middleware', () => {
  it('ok / created / noContent send the right status', async () => {
    const app = appWith((a) => {
      a.get('/ok', (_req, res) => ok(res, { a: 1 }));
      a.post('/created', (_req, res) => created(res, { id: 7 }));
      a.delete('/gone', (_req, res) => noContent(res));
    });
    expect((await request(app).get('/ok')).body).toEqual({ a: 1 });
    const c = await request(app).post('/created');
    expect(c.status).toBe(201);
    expect(c.body).toEqual({ id: 7 });
    expect((await request(app).delete('/gone')).status).toBe(204);
  });

  it.each([
    [new NotFoundError('Parcel not found'), 404, 'NOT_FOUND'],
    [new ConflictError('Place Already Exist'), 409, 'CONFLICT'],
    [new UnauthorizedError(), 401, 'UNAUTHORIZED'],
    [new ValidationError('Bad', [{ path: 'x', message: 'y' }]), 422, 'VALIDATION_ERROR'],
  ])('maps %s to JSON error', async (err, status, code) => {
    const app = appWith((a) => a.get('/x', asyncHandler(async () => { throw err; })));
    const res = await request(app).get('/x');
    expect(res.status).toBe(status);
    expect(res.body.error.code).toBe(code);
    expect(res.body.error.message).toBe(err.message);
  });

  it('includes details for validation errors', async () => {
    const app = appWith((a) => a.get('/x', () => { throw new ValidationError('Bad', [{ path: 'x', message: 'y' }]); }));
    const res = await request(app).get('/x');
    expect(res.body.error.details).toEqual([{ path: 'x', message: 'y' }]);
  });

  it('turns ZodError into 422', async () => {
    const app = appWith((a) => a.get('/x', () => { z.object({ a: z.string() }).parse({}); }));
    const res = await request(app).get('/x');
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details[0].path).toBe('a');
  });

  it('hides unexpected error messages behind a 500', async () => {
    const app = appWith((a) => a.get('/x', asyncHandler(async () => { throw new Error('ER_ACCESS_DENIED secret stuff'); })));
    const res = await request(app).get('/x');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: { code: 'INTERNAL', message: 'Internal server error' } });
  });

  it('returns 400 for malformed JSON bodies', async () => {
    const app = appWith((a) => a.post('/x', (_req, res) => ok(res, {})));
    const res = await request(app).post('/x').set('Content-Type', 'application/json').send('{bad');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('BAD_REQUEST');
  });

  it('returns 404 JSON for unknown routes', async () => {
    const res = await request(appWith(() => undefined)).get('/nope');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('parseId accepts positive integers and rejects anything else', () => {
    expect(parseId('12')).toBe(12);
    expect(() => parseId('0')).toThrow(ValidationError);
    expect(() => parseId('1;DROP')).toThrow(ValidationError);
    expect(() => parseId(undefined)).toThrow(ValidationError);
  });
});
