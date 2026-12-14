import express from 'express';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { pino } from 'pino';
import { AUTH_COOKIE, createTokenService, durationToMs, requireAuth } from '../../src/core/auth.js';
import { UnauthorizedError } from '../../src/core/errors.js';
import { errorHandler } from '../../src/core/middleware.js';

const secret = 's'.repeat(48);
const tokens = createTokenService({ secret, expiresIn: '1h' });

describe('token service', () => {
  it('signs and verifies a user, role included', () => {
    const token = tokens.sign({ id: 1, email: 'admin@example.test', role: 'admin' });
    expect(tokens.verify(token)).toEqual({ id: 1, email: 'admin@example.test', role: 'admin' });
    const assigner = tokens.sign({ id: 2, email: 'tsa@example.test', role: 'trip_assigner' });
    expect(tokens.verify(assigner)).toEqual({ id: 2, email: 'tsa@example.test', role: 'trip_assigner' });
    expect(jwt.decode(assigner)).toMatchObject({ role: 'trip_assigner', sub: '2' });
  });

  it('treats a pre-role token (no role claim) as admin (backward compat)', () => {
    const legacy = jwt.sign({ email: 'old@example.test' }, secret, { algorithm: 'HS256', subject: '7', expiresIn: 60 });
    expect(tokens.verify(legacy)).toEqual({ id: 7, email: 'old@example.test', role: 'admin' });
  });

  it('rejects a token with an unknown or non-string role', () => {
    for (const role of ['superuser', '', 5, null]) {
      const t = jwt.sign({ email: 'a@b.c', role }, secret, { algorithm: 'HS256', subject: '1', expiresIn: 60 });
      expect(() => tokens.verify(t), `role ${JSON.stringify(role)}`).toThrow(UnauthorizedError);
    }
  });

  it('rejects tampered, foreign and expired tokens', () => {
    const token = tokens.sign({ id: 1, email: 'a@b.c', role: 'admin' });
    expect(() => tokens.verify(token.slice(0, -2) + 'xx')).toThrow(UnauthorizedError);
    expect(() => tokens.verify(jwt.sign({ sub: '1', email: 'a@b.c' }, 'other'.repeat(10)))).toThrow(UnauthorizedError);
    const expired = jwt.sign({ sub: '1', email: 'a@b.c' }, secret, { expiresIn: -10 });
    expect(() => tokens.verify(expired)).toThrow(UnauthorizedError);
  });

  it('rejects tokens signed with alg none', () => {
    const none = jwt.sign({ sub: '1', email: 'a@b.c' }, '', { algorithm: 'none' });
    expect(() => tokens.verify(none)).toThrow(UnauthorizedError);
  });

  it('durationToMs understands s/m/h/d', () => {
    expect(durationToMs('30s')).toBe(30_000);
    expect(durationToMs('15m')).toBe(900_000);
    expect(durationToMs('8h')).toBe(28_800_000);
    expect(durationToMs('2d')).toBe(172_800_000);
    expect(durationToMs('60')).toBe(60_000);
  });
});

describe('requireAuth', () => {
  const app = express();
  app.use(cookieParser());
  app.get('/private', requireAuth(tokens), (req, res) => res.json({ user: req.user }));
  app.use(errorHandler(pino({ level: 'silent' })));

  it('401 without a cookie', async () => {
    const res = await request(app).get('/private');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('401 with a garbage cookie', async () => {
    const res = await request(app).get('/private').set('Cookie', `${AUTH_COOKIE}=garbage`);
    expect(res.status).toBe(401);
  });

  it('passes and exposes req.user with a valid cookie', async () => {
    const token = tokens.sign({ id: 3, email: 'x@y.z', role: 'trip_assigner' });
    const res = await request(app).get('/private').set('Cookie', `${AUTH_COOKIE}=${token}`);
    expect(res.status).toBe(200);
    expect(res.body.user).toEqual({ id: 3, email: 'x@y.z', role: 'trip_assigner' });
  });
});
