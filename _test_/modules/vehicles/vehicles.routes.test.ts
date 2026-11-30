import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { buildTestApp } from '../../helpers/testApp.js';
import { createMemoryVehiclesRepository, sampleVehicle } from './vehicles.memory.js';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'prl-veh-'));
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

const text = {
  vehicleNo: 'KA22Z9999', chesisNo: 'CH9', ownerName: 'Suresh', type: 'DOST', brand: 'Ashok', mobile: '9898123456', capacity: '1T',
  registerDate: '2025-05-05', availableStatus: '1', rcEx: '2026-01-01', licenseEx: '2026-02-01', insuranceEx: '2026-03-01', pucEx: '2026-04-01',
};
const pdf = Buffer.from('%PDF-1.4 test');

function app(seed = [sampleVehicle()]) {
  const repo = createMemoryVehiclesRepository(seed, [{ id: 1, name: 'Tempo' }]);
  return { repo, ...buildTestApp({ repos: { vehicles: repo }, env: { UPLOAD_DIR: dir, MAX_UPLOAD_MB: '1' } }) };
}

function form(r: request.Test, fields: Record<string, string>, files: string[] = ['rcBook', 'license', 'insurance', 'puc']) {
  for (const [k, v] of Object.entries(fields)) r.field(k, v);
  for (const f of files) r.attach(f, pdf, { filename: `${f}.pdf`, contentType: 'application/pdf' });
  return r;
}

describe('vehicles routes', () => {
  it('requires authentication', async () => {
    const { app: a } = app();
    expect((await request(a).get('/api/vehicles')).status).toBe(401);
    expect((await request(a).get('/api/vehicles/types')).status).toBe(401);
    expect((await request(a).get('/api/vehicles/1/documents/rcBook')).status).toBe(401);
  });

  it('lists, gets, filters available and expiry', async () => {
    const { agent } = app([sampleVehicle(), sampleVehicle({ id: 2, availableStatus: 2 })]);
    const api = await agent();
    expect((await api.get('/api/vehicles').expect(200)).body).toHaveLength(2);
    expect((await api.get('/api/vehicles/available').expect(200)).body).toHaveLength(1);
    expect((await api.get('/api/vehicles/expiry').expect(200)).body[0]).toMatchObject({ id: 1, rcEx: '2027-01-01' });
    expect((await api.get('/api/vehicles/1').expect(200)).body.vehicleNo).toBe('MH12AB1234');
    await api.get('/api/vehicles/99').expect(404);
    await api.get('/api/vehicles/abc').expect(422);
  });

  it('lists and adds vehicle types under /types', async () => {
    const { agent } = app();
    const api = await agent();
    expect((await api.get('/api/vehicles/types').expect(200)).body).toEqual([{ id: 1, name: 'Tempo' }]);
    expect((await api.post('/api/vehicles/types').send({ name: '407' }).expect(201)).body).toMatchObject({ name: '407' });
    await api.post('/api/vehicles/types').send({ name: 'Tempo' }).expect(409);
    await api.post('/api/vehicles/types').send({ name: ' ' }).expect(422);
  });

  it('creates a vehicle from multipart with four documents and serves a download', async () => {
    const { agent, repo } = app();
    const api = await agent();
    const res = await form(api.post('/api/vehicles'), text).expect(201);
    expect(res.body).toMatchObject({ vehicleNo: 'KA22Z9999', availableStatus: 1 });
    expect(res.body.rcBook).toMatch(/^[0-9a-f-]{36}\.pdf$/);
    expect(repo.rows).toHaveLength(2);
    const dl = await api.get(`/api/vehicles/${res.body.id}/documents/rcBook`).buffer(true).expect(200);
    expect(dl.headers['content-disposition']).toContain('rcBook.pdf');
  });

  it('rejects create when a document is missing and stores nothing', async () => {
    const { agent, repo } = app();
    const api = await agent();
    const before = fs.existsSync(path.join(dir, 'vehicles')) ? fs.readdirSync(path.join(dir, 'vehicles')).length : 0;
    const res = await form(api.post('/api/vehicles'), text, ['rcBook']).expect(422);
    expect(res.body.error.details.map((d: { path: string }) => d.path)).toContain('license');
    expect(repo.rows).toHaveLength(1);
    // Uploaded files are removed asynchronously after the 422, so poll instead of reading once.
    await vi.waitFor(() => expect(fs.readdirSync(path.join(dir, 'vehicles')).length).toBe(before));
  });

  it('rejects invalid body fields with 422 and cleans uploaded files', async () => {
    const { agent } = app();
    const api = await agent();
    const before = fs.existsSync(path.join(dir, 'vehicles')) ? fs.readdirSync(path.join(dir, 'vehicles')).length : 0;
    const res = await form(api.post('/api/vehicles'), { ...text, mobile: '123' }).expect(422);
    expect(res.body.error.details[0].path).toBe('body.mobile');
    await new Promise((r) => setTimeout(r, 50));
    expect(fs.readdirSync(path.join(dir, 'vehicles')).length).toBe(before);
  });

  it('rejects a bad mime type / extension with 422 and an oversize file with 413', async () => {
    const { agent } = app();
    const api = await agent();
    const bad = api.post('/api/vehicles');
    for (const [k, v] of Object.entries(text)) bad.field(k, v);
    bad.attach('rcBook', Buffer.from('MZ'), { filename: 'virus.exe', contentType: 'application/x-msdownload' });
    await bad.expect(422);
    const mismatch = api.post('/api/vehicles');
    for (const [k, v] of Object.entries(text)) mismatch.field(k, v);
    mismatch.attach('rcBook', pdf, { filename: 'x.png', contentType: 'application/pdf' });
    await mismatch.expect(422);
    const big = api.post('/api/vehicles');
    for (const [k, v] of Object.entries(text)) big.field(k, v);
    big.attach('rcBook', Buffer.alloc(1024 * 1024 + 10), { filename: 'big.pdf', contentType: 'application/pdf' });
    await big.expect(413);
  });

  it('update keeps existing documents when no file is sent and replaces one when sent', async () => {
    const { agent, repo } = app();
    const api = await agent();
    const kept = await form(api.put('/api/vehicles/1'), { ...text, ownerName: 'Changed' }, []).expect(200);
    expect(kept.body).toMatchObject({ ownerName: 'Changed', rcBook: 'rc-old.pdf', puc: 'puc-old.pdf' });
    const replaced = await form(api.put('/api/vehicles/1'), text, ['insurance']).expect(200);
    expect(replaced.body.insurance).not.toBe('ins-old.pdf');
    expect(replaced.body.license).toBe('lic-old.pdf');
    expect(repo.rows[0]?.insurance).toBe(replaced.body.insurance);
    await form(api.put('/api/vehicles/77'), text, []).expect(404);
  });

  it('deletes a vehicle', async () => {
    const { agent } = app();
    const api = await agent();
    await api.delete('/api/vehicles/1').expect(204);
    await api.delete('/api/vehicles/1').expect(404);
  });

  it('download 404 when the document is empty or the doc key is unknown', async () => {
    const { agent } = app([sampleVehicle({ puc: '' })]);
    const api = await agent();
    await api.get('/api/vehicles/1/documents/puc').expect(404);
    await api.get('/api/vehicles/1/documents/other').expect(422);
  });

  it('serves a legacy ./uploads/ document from LEGACY_UPLOAD_ROOT, 404 message when unavailable', async () => {
    const legacy = path.join(dir, 'legacy');
    fs.mkdirSync(path.join(legacy, 'vehicle', 'MH04', 'rc_book'), { recursive: true });
    fs.writeFileSync(path.join(legacy, 'vehicle', 'MH04', 'rc_book', 'hash1'), 'legacy-bytes');
    const seed = [sampleVehicle({ rcBook: './uploads/vehicle/MH04/rc_book/hash1', puc: './uploads/vehicle/MH04/puc/missing', license: './uploads/../x' })];
    const repo = createMemoryVehiclesRepository(seed, [{ id: 1, name: 'Tempo' }]);
    const t = buildTestApp({ repos: { vehicles: repo }, env: { UPLOAD_DIR: dir, LEGACY_UPLOAD_ROOT: legacy } });
    const api = await t.agent();
    const ok = await api.get('/api/vehicles/1/documents/rcBook').buffer(true).expect(200);
    expect(ok.headers['content-disposition']).toContain('rcBook');
    const missing = await api.get('/api/vehicles/1/documents/puc').expect(404);
    expect(missing.body.error).toMatchObject({ code: 'NOT_FOUND', message: 'Document file is not available on this server' });
    await api.get('/api/vehicles/1/documents/license').expect(404);
    const unset = app(seed);
    const api2 = await unset.agent();
    const r = await api2.get('/api/vehicles/1/documents/rcBook').expect(404);
    expect(r.body.error.message).toBe('Document file is not available on this server');
  });
});
