import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { pino } from 'pino';
import { validate } from '../../src/core/validate.js';
import { errorHandler } from '../../src/core/middleware.js';

function build() {
  const app = express();
  app.use(express.json());
  app.post(
    '/items/:id',
    validate({
      params: z.object({ id: z.coerce.number().int().positive() }),
      query: z.object({ dry: z.enum(['0', '1']).default('0') }),
      body: z.object({ name: z.string().trim().min(1), qty: z.coerce.number() }),
    }),
    (req, res) => {
      res.json({ params: req.params, query: req.query, body: req.body });
    },
  );
  app.use(errorHandler(pino({ level: 'silent' })));
  return app;
}

describe('validate middleware', () => {
  it('replaces body/query/params with the parsed values', async () => {
    const res = await request(build()).post('/items/5').send({ name: '  pen ', qty: '3', extra: 'dropped' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ params: { id: 5 }, query: { dry: '0' }, body: { name: 'pen', qty: 3 } });
  });

  it('responds 422 with per-field details', async () => {
    const res = await request(build()).post('/items/abc?dry=2').send({ name: '' });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    const paths = res.body.error.details.map((d: { path: string }) => d.path).sort();
    expect(paths).toEqual(['body.name', 'body.qty', 'params.id', 'query.dry']);
  });
});
