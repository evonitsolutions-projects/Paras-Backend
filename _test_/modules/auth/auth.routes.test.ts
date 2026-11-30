import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { AUTH_COOKIE } from '../../../src/core/auth.js';
import { buildTestApp, TEST_ADMIN } from '../../helpers/testApp.js';

function cookieHeader(res: request.Response): string {
  const raw = res.headers['set-cookie'] as unknown as string[] | undefined;
  const cookie = raw?.find((c) => c.startsWith(`${AUTH_COOKIE}=`));
  if (!cookie) throw new Error('no auth cookie set');
  return cookie;
}

describe('POST /api/auth/login', () => {
  it('sets an httpOnly, SameSite=Lax session cookie and returns the user', async () => {
    const { app } = buildTestApp();
    const res = await request(app).post('/api/auth/login').send({ email: TEST_ADMIN.email, password: TEST_ADMIN.password });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ user: { id: 1, email: TEST_ADMIN.email, username: TEST_ADMIN.email } });
    const cookie = cookieHeader(res);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(cookie).toMatch(/Path=\//);
    expect(cookie).not.toMatch(/;\s*Secure/i);
    expect(JSON.stringify(res.body)).not.toContain('password');
  });

  it('marks the cookie Secure when COOKIE_SECURE=true', async () => {
    const { app } = buildTestApp({ env: { COOKIE_SECURE: 'true' } });
    const res = await request(app).post('/api/auth/login').send({ email: TEST_ADMIN.email, password: TEST_ADMIN.password });
    expect(cookieHeader(res)).toMatch(/;\s*Secure/i);
  });

  it('accepts `username` as an alias for email (frontend login form)', async () => {
    const { app } = buildTestApp();
    const res = await request(app).post('/api/auth/login').send({ username: TEST_ADMIN.email, password: TEST_ADMIN.password });
    expect(res.status).toBe(200);
  });

  it('401 with INVALID_CREDENTIALS on a bad password, no cookie', async () => {
    const { app } = buildTestApp();
    const res = await request(app).post('/api/auth/login').send({ email: TEST_ADMIN.email, password: 'wrong' });
    expect(res.status).toBe(401);
    expect(res.body.error).toEqual({ code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' });
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  it('422 when fields are missing', async () => {
    const { app } = buildTestApp();
    const res = await request(app).post('/api/auth/login').send({});
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('GET /api/auth/me', () => {
  it('401 without a session', async () => {
    const { app } = buildTestApp();
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
  });

  it('returns the current user with a session', async () => {
    const { agent } = buildTestApp();
    const api = await agent();
    const res = await api.get('/api/auth/me');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ user: { id: 1, email: TEST_ADMIN.email, username: TEST_ADMIN.email } });
  });
});

describe('POST /api/auth/logout', () => {
  it('clears the cookie so the session no longer works', async () => {
    const { agent } = buildTestApp();
    const api = await agent();
    const res = await api.post('/api/auth/logout');
    expect(res.status).toBe(204);
    const cleared = cookieHeader(res);
    expect(cleared).toMatch(new RegExp(`^${AUTH_COOKIE}=;`));
    expect(cleared).toMatch(/Expires=Thu, 01 Jan 1970/);
    expect((await api.get('/api/auth/me')).status).toBe(401);
  });
});
