import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createRateLimiter } from '../../src/core/rateLimit.js';
import { AppError } from '../../src/core/errors.js';

function app(now: () => number) {
  const a = express();
  a.post('/x', createRateLimiter({ max: 2, windowMs: 1000, now }), (_req, res) => { res.sendStatus(204); });
  a.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(err instanceof AppError ? err.status : 500).json({ error: { code: err instanceof AppError ? err.code : 'X' } });
  });
  return a;
}

describe('createRateLimiter', () => {
  it('allows max requests, then 429, then resets after the window', async () => {
    let t = 0;
    const a = app(() => t);
    await request(a).post('/x').expect(204);
    await request(a).post('/x').expect(204);
    const res = await request(a).post('/x').expect(429);
    expect(res.body.error.code).toBe('TOO_MANY_REQUESTS');
    t = 1500;
    await request(a).post('/x').expect(204);
  });
});
