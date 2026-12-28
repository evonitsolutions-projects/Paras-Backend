import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { buildTestApp, TEST_ADMIN, TEST_ASSIGNER } from '../../helpers/testApp.js';
import { createMemoryAdminRepository } from '../auth/auth.memory.js';
import { createMemoryDriverDb, makeEmployee } from './driver.memory.js';

const DRIVER = { id: 3, email: 'umesh', password: 'driver-password', role: 'driver' } as const;
const OTHER = { id: 4, email: 'other', password: 'driver-password', role: 'driver' } as const;
const NOLINK = { id: 5, email: 'nolink', password: 'driver-password', role: 'driver' } as const;

// 1x1 transparent png
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

function setup() {
  const db = createMemoryDriverDb({
    employees: new Map([
      [DRIVER.id, makeEmployee()],
      [OTHER.id, makeEmployee({ empId: 11, firstName: 'Other', lastName: '', username: 'other' })],
    ]),
    trips: [
      { driverName: 'UMESH  PATIL', assignedDate: '2026-05-09', parcelId: 1, total: 500, to: 'BAILUR' },
      { driverName: 'umesh patil', assignedDate: '2026-05-09', parcelId: 2, total: 300, to: 'ALNAVAR', status: 2 },
      { driverName: 'Other', assignedDate: '2026-05-09', parcelId: 3, total: 100 },
      { driverName: 'Umesh Patil', assignedDate: '2025-01-01', parcelId: 4, total: 100 },
    ],
  });
  const admin = createMemoryAdminRepository(
    [TEST_ADMIN, TEST_ASSIGNER, DRIVER, OTHER, NOLINK].map((u) => ({ id: u.id, username: u.email, password: bcrypt.hashSync(u.password, 4), role: u.role })),
  );
  const t = buildTestApp({ repos: { admin, driver: db.repo } });
  return { ...t, db };
}
const driverAgent = (t: ReturnType<typeof setup>, u: { email: string; password: string } = DRIVER) => t.agent(u);

describe('driver login', () => {
  it('X-Client: driver returns the token and only lets drivers in', async () => {
    const { app } = setup();
    const ok = await request(app).post('/api/auth/login').set('X-Client', 'driver').send({ email: DRIVER.email, password: DRIVER.password }).expect(200);
    expect(ok.body.user.role).toBe('driver');
    expect(typeof ok.body.token).toBe('string');
    const bad = await request(app).post('/api/auth/login').set('X-Client', 'driver').send({ email: TEST_ASSIGNER.email, password: TEST_ASSIGNER.password }).expect(403);
    expect(bad.body.error.code).toBe('ROLE_NOT_ALLOWED');
    await request(app).post('/api/auth/login').set('X-Client', 'driver').send({ email: TEST_ADMIN.email, password: TEST_ADMIN.password }).expect(403);
  });
  it('the assigner app still refuses drivers', async () => {
    const { app } = setup();
    await request(app).post('/api/auth/login').set('X-Client', 'mobile').send({ email: DRIVER.email, password: DRIVER.password }).expect(403);
  });
});

describe('/api/driver access', () => {
  it('requires a session', async () => {
    const { app } = setup();
    await request(app).get('/api/driver/parcels').expect(401);
    await request(app).post('/api/driver/parcels/1/payments').send({}).expect(401);
  });
  it('trip assigners are refused', async () => {
    const t = setup();
    const api = await t.agent(TEST_ASSIGNER);
    await api.get('/api/driver/parcels').expect(403);
    await api.get('/api/driver/me').expect(403);
  });
  it('drivers cannot reach other API areas', async () => {
    const t = setup();
    const api = await driverAgent(t);
    await api.get('/api/parcels').expect(403);
    await api.get('/api/tripsheets/trips').expect(403);
    await api.delete('/api/driver/parcels/1').expect(403);
    await api.get('/api/driver/parcels/1/x').expect(403);
  });
  it('a driver login with no employee gets 403 NO_EMPLOYEE', async () => {
    const t = setup();
    const api = await driverAgent(t, NOLINK);
    const res = await api.get('/api/driver/me').expect(403);
    expect(res.body.error.code).toBe('NO_EMPLOYEE');
  });
});

describe('GET /api/driver/me', () => {
  it('returns the employee profile without any password', async () => {
    const t = setup();
    const api = await driverAgent(t);
    const res = await api.get('/api/driver/me').expect(200);
    expect(res.body).toEqual({ id: 10, name: 'Umesh Patil', username: 'umesh', phone: '9000000001', email: 'umesh@example.test', address: 'Belgaum', joinDate: '2024-01-01' });
  });
});

describe('GET /api/driver/parcels', () => {
  it('lists only this driver\'s parcels in range (name match ignores case and extra spaces)', async () => {
    const t = setup();
    const api = await driverAgent(t);
    const res = await api.get('/api/driver/parcels?from=2026-05-01&to=2026-05-10').expect(200);
    expect(res.body.map((p: { id: number }) => p.id).sort()).toEqual([1, 2]);
  });
  it('returns numbers, due and paid flags; filters by status', async () => {
    const t = setup();
    const api = await driverAgent(t);
    const all = await api.get('/api/driver/parcels?from=2026-05-01&to=2026-05-10').expect(200);
    const p1 = all.body.find((p: { id: number }) => p.id === 1);
    expect(p1).toMatchObject({ total: 500, collected: 0, due: 500, paid: false, toCity: 'BAILUR', vehicleNo: 'KA01' });
    const p2 = all.body.find((p: { id: number }) => p.id === 2);
    expect(p2).toMatchObject({ due: 0, paid: true });
    const pending = await api.get('/api/driver/parcels?from=2026-05-01&to=2026-05-10&status=pending').expect(200);
    expect(pending.body.map((p: { id: number }) => p.id)).toEqual([1]);
    const done = await api.get('/api/driver/parcels?from=2026-05-01&to=2026-05-10&status=done').expect(200);
    expect(done.body.map((p: { id: number }) => p.id)).toEqual([2]);
  });
  it('validates the range', async () => {
    const t = setup();
    const api = await driverAgent(t);
    await api.get('/api/driver/parcels?from=2026-05-10&to=2026-05-01').expect(422);
    await api.get('/api/driver/parcels?from=2026-01-01&to=2026-05-10').expect(422);
    await api.get('/api/driver/parcels?from=bad').expect(422);
  });
});

describe('GET /api/driver/parcels/:id', () => {
  it('returns the parcel with its payments; 404 for another driver\'s parcel', async () => {
    const t = setup();
    const api = await driverAgent(t);
    const res = await api.get('/api/driver/parcels/1').expect(200);
    expect(res.body).toMatchObject({ id: 1, due: 500, payments: [] });
    await api.get('/api/driver/parcels/3').expect(404);
    await api.get('/api/driver/parcels/999').expect(404);
  });
});

describe('POST /api/driver/parcels/:id/payments', () => {
  it('records cash, settles the parcel and updates the amounts', async () => {
    const t = setup();
    const api = await driverAgent(t);
    const res = await api.post('/api/driver/parcels/1/payments').field('mode', 'cash').field('amount', '500').expect(201);
    expect(res.body).toMatchObject({ parcelId: 1, mode: 'cash', amount: 500, transactionNo: '', hasScreenshot: false });
    expect(t.db.parcelState.get(1)).toEqual({ amtPaid: '500', amtPending: '0', status: '2', isPaid: 1 });
    const after = await api.get('/api/driver/parcels/1').expect(200);
    expect(after.body).toMatchObject({ due: 0, paid: true, collected: 500 });
    expect(after.body.payments).toHaveLength(1);
  });
  it('allows a part payment, then refuses more than what is due', async () => {
    const t = setup();
    const api = await driverAgent(t);
    await api.post('/api/driver/parcels/1/payments').field('mode', 'cash').field('amount', '200').expect(201);
    expect(t.db.parcelState.get(1)).toMatchObject({ amtPaid: '200', amtPending: '300', status: '1', isPaid: 0 });
    const over = await api.post('/api/driver/parcels/1/payments').field('mode', 'cash').field('amount', '301').expect(422);
    expect(over.body.error.message).toContain('300');
    await api.post('/api/driver/parcels/1/payments').field('mode', 'cash').field('amount', '300').expect(201);
    await api.post('/api/driver/parcels/1/payments').field('mode', 'cash').field('amount', '1').expect(422);
  });
  it('refuses a parcel the consignor already paid, and another driver\'s parcel', async () => {
    const t = setup();
    const api = await driverAgent(t);
    await api.post('/api/driver/parcels/2/payments').field('mode', 'cash').field('amount', '1').expect(422);
    await api.post('/api/driver/parcels/3/payments').field('mode', 'cash').field('amount', '1').expect(404);
    expect(t.db.payments).toHaveLength(0);
  });
  it('validates mode and amount', async () => {
    const t = setup();
    const api = await driverAgent(t);
    await api.post('/api/driver/parcels/1/payments').field('mode', 'card').field('amount', '5').expect(422);
    await api.post('/api/driver/parcels/1/payments').field('mode', 'cash').field('amount', '0').expect(422);
    await api.post('/api/driver/parcels/1/payments').field('mode', 'cash').field('amount', '-3').expect(422);
    await api.post('/api/driver/parcels/1/payments').field('mode', 'cash').field('amount', 'abc').expect(422);
    await api.post('/api/driver/parcels/1/payments').field('mode', 'cash').expect(422);
  });
  it('UPI needs a transaction number or a screenshot', async () => {
    const t = setup();
    const api = await driverAgent(t);
    const none = await api.post('/api/driver/parcels/1/payments').field('mode', 'upi').field('amount', '100').expect(422);
    expect(none.body.error.details[0].path).toBe('transactionNo');
    const txn = await api.post('/api/driver/parcels/1/payments').field('mode', 'upi').field('amount', '100').field('transactionNo', ' 4123 ').expect(201);
    expect(txn.body).toMatchObject({ mode: 'upi', transactionNo: '4123', hasScreenshot: false });
  });
  describe('screenshot', () => {
    const dir = path.resolve('./uploads-test/payments');
    afterAll(() => fs.rmSync(path.resolve('./uploads-test'), { recursive: true, force: true }));
    it('stores an image, serves it to its driver only, and rejects other file types', async () => {
      fs.rmSync(dir, { recursive: true, force: true });
      const t = setup();
      const api = await driverAgent(t);
      const res = await api.post('/api/driver/parcels/1/payments').field('mode', 'upi').field('amount', '100').attach('screenshot', PNG, 'pay.png').expect(201);
      expect(res.body.hasScreenshot).toBe(true);
      expect(res.body).not.toHaveProperty('screenshot');
      expect(fs.readdirSync(dir)).toHaveLength(1);
      const img = await api.get(`/api/driver/payments/${res.body.id}/screenshot`).expect(200);
      expect(img.headers['content-type']).toContain('image/png');
      const other = await driverAgent(t, OTHER);
      await other.get(`/api/driver/payments/${res.body.id}/screenshot`).expect(404);
      await (await t.agent()).get(`/api/driver/payments/${res.body.id}/screenshot`).expect(200);
      await api.post('/api/driver/parcels/1/payments').field('mode', 'upi').field('amount', '10').attach('screenshot', Buffer.from('%PDF'), 'x.pdf').expect(422);
    });
    it('deletes the uploaded file when the payment is refused', async () => {
      fs.rmSync(dir, { recursive: true, force: true });
      const t = setup();
      const api = await driverAgent(t);
      await api.post('/api/driver/parcels/1/payments').field('mode', 'upi').field('amount', '9999').attach('screenshot', PNG, 'pay.png').expect(422);
      await new Promise((r) => setTimeout(r, 50));
      expect(fs.existsSync(dir) ? fs.readdirSync(dir) : []).toHaveLength(0);
    });
  });
});

describe('GET /api/driver/dashboard', () => {
  it('counts parcels and today\'s collections', async () => {
    const t = setup();
    const api = await driverAgent(t);
    t.db.today = new Date().toISOString().slice(0, 10);
    const res = await api.get('/api/driver/dashboard').expect(200);
    // trips are dated 2026-05-09, so with the real clock none fall in the last 7 days
    expect(res.body).toMatchObject({ parcels: 0, delivered: 0, pending: 0, dueAmount: 0, today: { cash: 0, upi: 0, total: 0, count: 0 } });
    expect(res.body.from <= res.body.to).toBe(true);
    expect(res.body.trips).toEqual([]);
  });

  it('shows today\'s vehicle and route, which can differ from another day', async () => {
    const t = setup();
    const api = await driverAgent(t);
    const today = new Date();
    const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const yesterday = new Date(today.getTime() - 86_400_000);
    t.db.trips.push(
      { driverName: 'Umesh Patil', assignedDate: ymd(today), vehicleNo: 'KA22B2222', parcelId: 11, total: 100, to: 'BAILUR' },
      { driverName: 'Umesh Patil', assignedDate: ymd(today), vehicleNo: 'KA22B2222', parcelId: 12, total: 50, to: 'ALNAVAR' },
      { driverName: 'Umesh Patil', assignedDate: ymd(today), vehicleNo: 'KA22B2222', parcelId: 13, total: 70, to: 'BAILUR', status: 2 },
      { driverName: 'Umesh Patil', assignedDate: ymd(yesterday), vehicleNo: 'KA11A1111', parcelId: 14, total: 90, to: 'DHARWAD' },
    );
    const res = await api.get('/api/driver/dashboard').expect(200);
    expect(res.body.trips).toEqual([
      {
        date: ymd(today), vehicleNo: 'KA22B2222', parcels: 3, delivered: 1, dueAmount: 150,
        route: [{ city: 'BAILUR', parcels: 2, due: 100 }, { city: 'ALNAVAR', parcels: 1, due: 50 }],
        hamali: [], hamaliCharge: 0,
      },
    ]);
  });

  it('shows the trip\'s hamali workers and charge', async () => {
    const t = setup();
    const api = await driverAgent(t);
    const d = new Date();
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    t.db.trips.push(
      { driverName: 'Umesh Patil', assignedDate: today, vehicleNo: 'KA22B2222', parcelId: 11, total: 100, hamali1: 'BASU HAMAL', hamali2: '', hamaliCharge: 350 },
      { driverName: 'Umesh Patil', assignedDate: today, vehicleNo: 'KA22B2222', parcelId: 12, total: 50, hamali1: 'BASU HAMAL', hamali2: '', hamaliCharge: 350 },
    );
    const res = await api.get('/api/driver/dashboard').expect(200);
    expect(res.body.trips[0]).toMatchObject({ hamali: ['BASU HAMAL'], hamaliCharge: 350 });
    const parcels = await api.get('/api/driver/parcels').expect(200);
    expect(JSON.stringify(parcels.body)).toContain('"hamaliCharge":350');
  });
});

describe('POST /api/driver/parcels/:id/return', () => {
  it('logs the return, takes the parcel off the trip and keeps collected money on record', async () => {
    const t = setup();
    const api = await driverAgent(t);
    await api.post('/api/driver/parcels/1/payments').field('mode', 'cash').field('amount', '200').expect(201);
    const res = await api.post('/api/driver/parcels/1/return').send({ reason: 'consignee_refused', note: ' shop closed ' }).expect(201);
    expect(res.body).toMatchObject({ parcelId: 1, reason: 'consignee_refused', note: 'shop closed' });
    expect(t.db.returns).toHaveLength(1);
    expect(t.db.returns[0]).toMatchObject({ empId: 10, driverName: 'Umesh Patil', parcelId: 1, collected: 200 });
    await api.get('/api/driver/parcels/1').expect(404);
    const left = await api.get('/api/driver/parcels?from=2026-05-01&to=2026-05-10').expect(200);
    expect(left.body.map((p: { id: number }) => p.id)).toEqual([2]);
    expect(t.db.payments).toHaveLength(1);
  });
  it('needs a reason from the list; "other" needs a note', async () => {
    const t = setup();
    const api = await driverAgent(t);
    await api.post('/api/driver/parcels/1/return').send({}).expect(422);
    await api.post('/api/driver/parcels/1/return').send({ reason: 'bored' }).expect(422);
    await api.post('/api/driver/parcels/1/return').send({ reason: 'other' }).expect(422);
    await api.post('/api/driver/parcels/1/return').send({ reason: 'other', note: '   ' }).expect(422);
    await api.post('/api/driver/parcels/1/return').send({ reason: 'damaged', note: 'x'.repeat(256) }).expect(422);
    expect(t.db.returns).toHaveLength(0);
    await api.post('/api/driver/parcels/1/return').send({ reason: 'other', note: 'Road blocked' }).expect(201);
  });
  it('refuses another driver\'s parcel and one already returned', async () => {
    const t = setup();
    const api = await driverAgent(t);
    await api.post('/api/driver/parcels/3/return').send({ reason: 'damaged' }).expect(404);
    await api.post('/api/driver/parcels/999/return').send({ reason: 'damaged' }).expect(404);
    await api.post('/api/driver/parcels/1/return').send({ reason: 'damaged' }).expect(201);
    await api.post('/api/driver/parcels/1/return').send({ reason: 'damaged' }).expect(404);
  });
  it('needs a driver session', async () => {
    const t = setup();
    await request(t.app).post('/api/driver/parcels/1/return').send({ reason: 'damaged' }).expect(401);
    const api = await t.agent(TEST_ASSIGNER);
    await api.post('/api/driver/parcels/1/return').send({ reason: 'damaged' }).expect(403);
  });
});
