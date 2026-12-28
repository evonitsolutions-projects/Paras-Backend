import bcrypt from 'bcryptjs';
import { describe, expect, it } from 'vitest';
import { buildTestApp, TEST_ADMIN, TEST_ASSIGNER } from '../../helpers/testApp.js';
import { createMemoryAdminRepository } from '../auth/auth.memory.js';
import { createMemoryAuditRepository } from '../audit/audit.memory.js';
import { createMemoryReturnsRepository } from './returns.memory.js';
import type { ReturnedParcel } from '../../../src/modules/returns/returns.types.js';

const MANAGER = { id: 7, email: 'mgr1@test.local', password: 'manager-pass', role: 'manager' } as const;
const DRIVER = { id: 8, email: 'drv', password: 'driver-pass', role: 'driver' } as const;

const row = (id: number, parcelId: number, over: Partial<ReturnedParcel> = {}): ReturnedParcel => ({
  id, parcelId, reason: 'consignee_refused', note: '', driverId: 10, driverName: 'Umesh Patil', vehicleNo: 'KA01', assignedDate: '2026-05-09',
  returnedAt: `2026-05-10T1${id}:00:00.000Z`, collected: 0, consignorName: 'Sender', consigneeName: 'Shop', toCity: 'BAILUR', total: 500, unassigned: true, ...over,
});

async function setup() {
  const returns = createMemoryReturnsRepository([
    row(1, 100),
    row(2, 101, { reason: 'damaged', driverId: 11, driverName: 'Other Driver', returnedAt: '2026-05-11T09:00:00.000Z' }),
    row(3, 102, { collected: 150 }),
  ]);
  const audit = createMemoryAuditRepository();
  await audit.insert({ actor: { id: MANAGER.id, email: MANAGER.email, role: 'manager' }, action: 'create', entity: 'parcel', entityId: 101, summary: 'Added LR 101' });
  const admin = createMemoryAdminRepository(
    [TEST_ADMIN, TEST_ASSIGNER, MANAGER, DRIVER].map((u) => ({ id: u.id, username: u.email, password: bcrypt.hashSync(u.password, 4), role: u.role })),
  );
  return buildTestApp({ repos: { admin, returns, audit } });
}

describe('GET /api/returns', () => {
  it('admin sees every return, newest first, with parcel details', async () => {
    const t = await setup();
    const api = await t.agent(TEST_ADMIN);
    const res = await api.get('/api/returns').expect(200);
    expect(res.body.total).toBe(3);
    expect(res.body.rows.map((r: { id: number }) => r.id)).toEqual([3, 2, 1]);
    expect(res.body.rows[0]).toMatchObject({ parcelId: 102, collected: 150, toCity: 'BAILUR', driverName: 'Umesh Patil' });
  });
  it('filters by driver, reason and date', async () => {
    const t = await setup();
    const api = await t.agent(TEST_ADMIN);
    expect((await api.get('/api/returns?driverId=11').expect(200)).body.rows.map((r: { id: number }) => r.id)).toEqual([2]);
    expect((await api.get('/api/returns?reason=damaged').expect(200)).body.total).toBe(1);
    expect((await api.get('/api/returns?from=2026-05-11&to=2026-05-11').expect(200)).body.rows.map((r: { id: number }) => r.id)).toEqual([2]);
    await api.get('/api/returns?reason=bored').expect(422);
    await api.get('/api/returns?from=nope').expect(422);
  });
  it('a manager sees only returns of parcels they entered', async () => {
    const t = await setup();
    const api = await t.agent(MANAGER);
    const res = await api.get('/api/returns').expect(200);
    expect(res.body.rows.map((r: { parcelId: number }) => r.parcelId)).toEqual([101]);
  });
  it('is closed to trip assigners and drivers, and to anonymous callers', async () => {
    const t = await setup();
    await t.agent(TEST_ASSIGNER).then((a) => a.get('/api/returns').expect(403));
    await t.agent(DRIVER).then((a) => a.get('/api/returns').expect(403));
    const { default: request } = await import('supertest');
    await request(t.app).get('/api/returns').expect(401);
  });
});

describe('GET /api/returns/drivers', () => {
  it('lists drivers that returned parcels', async () => {
    const t = await setup();
    const res = await (await t.agent(TEST_ADMIN)).get('/api/returns/drivers').expect(200);
    expect(res.body).toEqual([{ id: 10, name: 'Umesh Patil' }, { id: 11, name: 'Other Driver' }]);
  });
});
