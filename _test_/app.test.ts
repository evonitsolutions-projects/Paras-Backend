import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp, MODULE_MOUNTS } from '../src/app.js';
import { createContainer } from '../src/container.js';
import type { Db } from '../src/core/db.js';
import { buildTestApp, testEnv } from './helpers/testApp.js';

describe('app', () => {
  it('GET /api/health is public and reports db unconfigured without a pool', async () => {
    const { app } = buildTestApp();
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'ok', db: 'unconfigured' });
  });

  it('GET /api/health reports db up/down from a ping', async () => {
    const fakeDb = (fail: boolean): Db => ({
      query: async <T>() => { if (fail) throw new Error('down'); return [{ ok: 1 }] as T[]; },
      exec: async () => ({ insertId: 0, affectedRows: 0 }),
      tx: async () => { throw new Error('unused'); },
      close: async () => undefined,
    });
    const up = await request(createApp(createContainer({ env: testEnv(), db: fakeDb(false) }))).get('/api/health');
    expect(up.body.db).toBe('up');
    const down = await request(createApp(createContainer({ env: testEnv(), db: fakeDb(true) }))).get('/api/health');
    expect(down.status).toBe(503);
    expect(down.body).toMatchObject({ status: 'degraded', db: 'down' });
  });

  it('sets security headers (helmet) and CORS with credentials for the configured origin', async () => {
    const { app } = buildTestApp();
    const res = await request(app).get('/api/health').set('Origin', 'http://localhost:5173');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(res.headers['access-control-allow-credentials']).toBe('true');
    const other = await request(app).get('/api/health').set('Origin', 'http://evil.test');
    expect(other.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('exposes Content-Disposition to the browser via CORS', async () => {
    const { app } = buildTestApp();
    const res = await request(app).get('/api/health').set('Origin', 'http://localhost:5173');
    expect(res.headers['access-control-expose-headers']).toContain('Content-Disposition');
  });

  it.each(MODULE_MOUNTS.map((m) => m.path))('protects /api/%s with 401 when not logged in', async (path) => {
    const { app } = buildTestApp();
    const res = await request(app).get(`/api/${path}`);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('unknown /api routes are 401 without a session and 404 with one', async () => {
    const { app, agent } = buildTestApp();
    expect((await request(app).get('/api/nope')).status).toBe(401);
    const api = await agent();
    const res = await api.get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('non-/api routes are 404 JSON', async () => {
    const { app } = buildTestApp();
    const res = await request(app).get('/');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});
