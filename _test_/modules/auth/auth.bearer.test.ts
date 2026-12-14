import jwt from 'jsonwebtoken';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { authCookie, buildTestApp, TEST_ADMIN, TEST_ASSIGNER } from '../../helpers/testApp.js';
import { createMemoryDashboardRepository } from '../dashboard/dashboard.memory.js';

const counts = { parcels: 1, staff: 2, vehicles: 3, customers: 4 };

function setup() {
  return buildTestApp({ repos: { dashboard: createMemoryDashboardRepository(counts, []) } });
}

function login(app: ReturnType<typeof setup>['app'], mobile: boolean, user: { email: string; password: string } = TEST_ADMIN) {
  const req = request(app).post('/api/auth/login');
  if (mobile) req.set('X-Client', 'mobile');
  return req.send({ email: user.email, password: user.password });
}

describe('requireAuth: Authorization: Bearer', () => {
  it('accepts a valid bearer token on a protected route', async () => {
    const { app, container } = setup();
    const token = container.tokens.sign(TEST_ADMIN);
    const res = await request(app).get('/api/dashboard').set('Authorization', `Bearer ${token}`).expect(200);
    expect(res.body).toEqual(counts);
  });

  it('401 for an invalid bearer token', async () => {
    const { app } = setup();
    await request(app).get('/api/dashboard').set('Authorization', 'Bearer not.a.jwt').expect(401);
  });

  it('401 for an expired bearer token', async () => {
    const { app, env } = setup();
    const expired = jwt.sign({ email: TEST_ADMIN.email }, env.JWT_SECRET, { subject: String(TEST_ADMIN.id), expiresIn: -10 });
    await request(app).get('/api/dashboard').set('Authorization', `Bearer ${expired}`).expect(401);
  });

  it('401 for malformed Authorization headers', async () => {
    const { app, container } = setup();
    const token = container.tokens.sign(TEST_ADMIN);
    for (const value of ['Bearer', 'Bearer ', token, `Basic ${token}`, `Bearer ${token} extra`, `Token ${token}`]) {
      const res = await request(app).get('/api/dashboard').set('Authorization', value);
      expect(res.status, `Authorization: ${value}`).toBe(401);
    }
  });

  it('cookie still works without a bearer header', async () => {
    const { app, container } = setup();
    await request(app).get('/api/dashboard').set('Cookie', authCookie(container)).expect(200);
  });

  it('cookie takes precedence over the bearer header', async () => {
    const { app, container } = setup();
    const token = container.tokens.sign(TEST_ADMIN);
    await request(app)
      .get('/api/dashboard')
      .set('Cookie', 'prl_token=garbage')
      .set('Authorization', `Bearer ${token}`)
      .expect(401);
  });
});

describe('POST /api/auth/login token in body', () => {
  it('without X-Client: mobile the body is exactly { user } (no token)', async () => {
    const { app } = setup();
    const res = await login(app, false).expect(200);
    expect(res.body).toEqual({ user: { id: 1, email: TEST_ADMIN.email, username: TEST_ADMIN.email, role: 'admin' } });
    expect(res.body).not.toHaveProperty('token');
  });

  it('ignores other X-Client values', async () => {
    const { app } = setup();
    const res = await request(app).post('/api/auth/login').set('X-Client', 'web').send({ email: TEST_ADMIN.email, password: TEST_ADMIN.password }).expect(200);
    expect(res.body).not.toHaveProperty('token');
  });

  it('with X-Client: mobile a trip_assigner gets { user, token }, the cookie is still set, and the token works as bearer', async () => {
    const { app } = setup();
    const res = await login(app, true, TEST_ASSIGNER).expect(200);
    expect(res.body.user).toEqual({ id: 2, email: TEST_ASSIGNER.email, username: TEST_ASSIGNER.email, role: 'trip_assigner' });
    expect(typeof res.body.token).toBe('string');
    expect(Object.keys(res.body).sort()).toEqual(['token', 'user']);
    const cookies = res.headers['set-cookie'] as unknown as string[];
    expect(cookies.some((c) => c.startsWith('prl_token='))).toBe(true);
    const token = res.body.token as string;
    await request(app).get('/api/dashboard/today').set('Authorization', `Bearer ${token}`).expect(200);
    const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`).expect(200);
    expect(me.body.user).toEqual({ id: 2, email: TEST_ASSIGNER.email, username: TEST_ASSIGNER.email, role: 'trip_assigner' });
  });

  it('with X-Client: mobile an admin is refused: 403 ROLE_NOT_ALLOWED, no cookie, no token', async () => {
    const { app } = setup();
    const res = await login(app, true).expect(403);
    expect(res.body).toEqual({ error: { code: 'ROLE_NOT_ALLOWED', message: 'This app is only for trip sheet assigners.' } });
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  it('with X-Client: mobile wrong credentials are still 401 INVALID_CREDENTIALS', async () => {
    const { app } = setup();
    const res = await login(app, true, { email: TEST_ADMIN.email, password: 'nope' }).expect(401);
    expect(res.body.error).toEqual({ code: 'INVALID_CREDENTIALS', message: 'Invalid username or password' });
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  it('a trip_assigner may log in on the web (no header): cookie, { user } only', async () => {
    const { app } = setup();
    const res = await login(app, false, TEST_ASSIGNER).expect(200);
    expect(res.body).toEqual({ user: { id: 2, email: TEST_ASSIGNER.email, username: TEST_ASSIGNER.email, role: 'trip_assigner' } });
    const cookies = res.headers['set-cookie'] as unknown as string[];
    expect(cookies.some((c) => c.startsWith('prl_token='))).toBe(true);
  });

  it('a token signed before roles existed (no role claim) is treated as admin', async () => {
    const { app, env } = setup();
    const legacy = jwt.sign({ email: TEST_ADMIN.email }, env.JWT_SECRET, { algorithm: 'HS256', subject: String(TEST_ADMIN.id), expiresIn: 60 });
    const res = await request(app).get('/api/dashboard').set('Authorization', `Bearer ${legacy}`).expect(200);
    expect(res.body).toEqual(counts);
  });
});
