import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { buildTestApp } from '../../helpers/testApp.js';
import { createMemoryEmployeesRepository, sampleEmployee } from './employees.memory.js';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'prl-emp-'));
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

const body = {
  fname: 'Amit', lname: 'Shah', address: 'Mumbai', email: 'a@b.com', dob: '1992-02-02', contactNumber: '9898123456', joinDate: '2025-01-01',
  monthlySalary: 12000, departmentId: 1, positionId: 2,
};
const pdf = Buffer.from('%PDF-1.4 x');

function app() {
  const repo = createMemoryEmployeesRepository([sampleEmployee()]);
  return { repo, ...buildTestApp({ repos: { employees: repo }, env: { UPLOAD_DIR: dir, MAX_UPLOAD_MB: '1' } }) };
}

describe('employees routes', () => {
  it('requires authentication', async () => {
    const { app: a } = app();
    expect((await request(a).get('/api/employees')).status).toBe(401);
  });

  it('lists with a join-date filter and never returns a password field', async () => {
    const { agent } = app();
    const api = await agent();
    const all = (await api.get('/api/employees').expect(200)).body;
    expect(all).toHaveLength(1);
    expect(JSON.stringify(all)).not.toMatch(/password/i);
    expect((await api.get('/api/employees?from=2025-01-01&to=2025-12-31').expect(200)).body).toHaveLength(0);
    await api.get('/api/employees?from=bad').expect(422);
  });

  it('creates from JSON', async () => {
    const { agent } = app();
    const api = await agent();
    const res = await api.post('/api/employees').send(body).expect(201);
    expect(res.body).toMatchObject({ fname: 'Amit', monthlySalary: 12000, pan: '', licence: '' });
    expect(JSON.stringify(res.body)).not.toMatch(/password/i);
  });

  it('validates the body (422) and unknown department', async () => {
    const { agent } = app();
    const api = await agent();
    expect((await api.post('/api/employees').send({ ...body, fname: '' }).expect(422)).body.error.details[0].path).toBe('body.fname');
    await api.post('/api/employees').send({ ...body, contactNumber: '12' }).expect(422);
    await api.post('/api/employees').send({ ...body, departmentId: 99 }).expect(422);
  });

  it('creates from multipart with licence and PAN uploads and serves them', async () => {
    const { agent } = app();
    const api = await agent();
    const r = api.post('/api/employees');
    for (const [k, v] of Object.entries(body)) r.field(k, String(v));
    r.attach('pan', pdf, { filename: 'pan.pdf', contentType: 'application/pdf' });
    r.attach('licence', Buffer.from('x'), { filename: 'l.png', contentType: 'image/png' });
    const res = await r.expect(201);
    expect(res.body.pan).toMatch(/\.pdf$/);
    expect(res.body.licence).toMatch(/\.png$/);
    await api.get(`/api/employees/${res.body.id}/documents/pan`).buffer(true).expect(200);
    await api.get(`/api/employees/${res.body.id}/documents/bogus`).expect(422);
  });

  it('rejects bad mime/extension with 422 and oversize with 413', async () => {
    const { agent } = app();
    const api = await agent();
    const bad = api.post('/api/employees');
    for (const [k, v] of Object.entries(body)) bad.field(k, String(v));
    bad.attach('pan', Buffer.from('x'), { filename: 'a.exe', contentType: 'application/octet-stream' });
    await bad.expect(422);
    const big = api.post('/api/employees');
    for (const [k, v] of Object.entries(body)) big.field(k, String(v));
    big.attach('pan', Buffer.alloc(1024 * 1024 + 5), { filename: 'a.pdf', contentType: 'application/pdf' });
    await big.expect(413);
  });

  it('updates (keeping docs), gets and deletes', async () => {
    const { agent } = app();
    const api = await agent();
    const up = await api.put('/api/employees/1').send({ ...body, fname: 'Changed' }).expect(200);
    expect(up.body).toMatchObject({ fname: 'Changed', pan: 'pan-old.pdf' });
    expect((await api.get('/api/employees/1').expect(200)).body.fname).toBe('Changed');
    await api.put('/api/employees/9').send(body).expect(404);
    await api.delete('/api/employees/1').expect(204);
    await api.delete('/api/employees/1').expect(404);
    await api.get('/api/employees/1').expect(404);
  });
});
