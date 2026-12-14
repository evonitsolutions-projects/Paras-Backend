import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { AUTH_COOKIE } from '../../../src/core/auth.js';
import { buildTestApp, TEST_ADMIN, TEST_ASSIGNER } from '../../helpers/testApp.js';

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
    expect(res.body).toEqual({ user: { id: 1, email: TEST_ADMIN.email, username: TEST_ADMIN.email, role: 'admin' } });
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
    expect(res.body.error).toEqual({ code: 'INVALID_CREDENTIALS', message: 'Invalid username or password' });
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
    expect(res.body).toEqual({ user: { id: 1, email: TEST_ADMIN.email, username: TEST_ADMIN.email, role: 'admin' } });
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

describe('POST /api/auth/change-password', () => {
  const body = (over: Record<string, unknown> = {}) => ({ currentPassword: TEST_ADMIN.password, newPassword: 'a-new-password', ...over });

  it('requires a session (401)', async () => {
    const { app } = buildTestApp();
    await request(app).post('/api/auth/change-password').send(body()).expect(401);
  });

  it('204 and the new password works for login; the old one no longer does', async () => {
    const { app, agent } = buildTestApp();
    const api = await agent();
    await api.post('/api/auth/change-password').send(body()).expect(204);
    await request(app).post('/api/auth/login').send({ email: TEST_ADMIN.email, password: TEST_ADMIN.password }).expect(401);
    await request(app).post('/api/auth/login').send({ email: TEST_ADMIN.email, password: 'a-new-password' }).expect(200);
  });

  it('wrong current password is 400 INVALID_CURRENT_PASSWORD (not 401) and keeps the old password', async () => {
    const { app, agent } = buildTestApp();
    const api = await agent();
    const res = await api.post('/api/auth/change-password').send(body({ currentPassword: 'wrong' })).expect(400);
    expect(res.body).toEqual({ error: { code: 'INVALID_CURRENT_PASSWORD', message: 'Current password is incorrect' } });
    await request(app).post('/api/auth/login').send({ email: TEST_ADMIN.email, password: TEST_ADMIN.password }).expect(200);
  });

  it('422 for a short, too long, missing or unchanged new password', async () => {
    const { agent } = buildTestApp();
    const api = await agent();
    await api.post('/api/auth/change-password').send(body({ newPassword: 'short' })).expect(422);
    await api.post('/api/auth/change-password').send(body({ newPassword: 'x'.repeat(201) })).expect(422);
    await api.post('/api/auth/change-password').send({ currentPassword: TEST_ADMIN.password }).expect(422);
    const same = await api.post('/api/auth/change-password').send(body({ newPassword: TEST_ADMIN.password })).expect(422);
    expect(same.body.error.details[0].path).toBe('body.newPassword');
  });

  it('works for a trip_assigner with a mobile bearer token and never echoes passwords', async () => {
    const { app } = buildTestApp();
    const login = await request(app).post('/api/auth/login').set('X-Client', 'mobile').send({ email: TEST_ASSIGNER.email, password: TEST_ASSIGNER.password }).expect(200);
    const res = await request(app)
      .post('/api/auth/change-password').set('Authorization', `Bearer ${login.body.token as string}`)
      .send({ currentPassword: TEST_ASSIGNER.password, newPassword: 'assigner-new-pass' }).expect(204);
    expect(res.text).toBe('');
    await request(app).post('/api/auth/login').set('X-Client', 'mobile').send({ email: TEST_ASSIGNER.email, password: 'assigner-new-pass' }).expect(200);
  });
});
