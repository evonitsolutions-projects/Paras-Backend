import bcrypt from 'bcryptjs';
import { describe, expect, it } from 'vitest';
import { buildTestApp, TEST_ADMIN } from '../../helpers/testApp.js';
import { createMemoryAdminRepository } from '../auth/auth.memory.js';
import { createMemoryDb, createMemoryParcelsRepository, makeParcel } from '../parcels/parcels.memory.js';
import { createMemoryCitiesRepository } from '../cities/cities.memory.js';
import { createMemoryMaterialsRepository } from '../materials/materials.memory.js';
import { createMemoryMembersRepository } from '../members/members.memory.js';
import { createMemoryReportsRepository } from '../reports/reports.memory.js';
import { createMemoryAuditRepository } from './audit.memory.js';

const M1 = { email: 'm1@example.test', password: 'manager-one-pw' };
const M2 = { email: 'm2@example.test', password: 'manager-two-pw' };

const body = (over: Record<string, unknown> = {}) => ({
  date: '2024-05-01', consignorName: 'A', consigneeName: 'B', toCity: 'Pune', material: 'DAG', noOfPackage: '3',
  freight: 100, hamali: 20, crossAmount: 5, otherCharges: 3, amtPaid: 50, statusOfAmount: 1, ...over,
});

async function setup() {
  const db = createMemoryDb({ parcels: [makeParcel({ id: 1 })] });
  const audit = createMemoryAuditRepository();
  const admin = createMemoryAdminRepository(
    [
      { id: 1, username: TEST_ADMIN.email, password: bcrypt.hashSync(TEST_ADMIN.password, 4), role: 'admin' },
      { id: 11, username: M1.email, password: bcrypt.hashSync(M1.password, 4), role: 'manager' },
      { id: 12, username: M2.email, password: bcrypt.hashSync(M2.password, 4), role: 'manager' },
    ],
  );
  const t = buildTestApp({ repos: { admin, audit, parcels: createMemoryParcelsRepository(db), cities: createMemoryCitiesRepository(), materials: createMemoryMaterialsRepository(), members: createMemoryMembersRepository(), reports: createMemoryReportsRepository(db) } });
  return { ...t, db, audit, admin: await t.agent(), m1: await t.agent(M1), m2: await t.agent(M2) };
}

describe('manager role', () => {
  it('logs the login', async () => {
    const { audit } = await setup();
    expect(audit.rows.filter((r) => r.action === 'login').map((r) => r.actorName)).toEqual([M1.email, M2.email]);
  });

  it('only reaches parcels, the Day Book and the parcel form lookups', async () => {
    const { m1 } = await setup();
    await m1.get('/api/parcels').expect(200);
    await m1.get('/api/reports/daybook?from=2024-01-01&to=2024-12-31').expect(200);
    for (const url of ['/api/tripsheets/unassigned', '/api/vehicles', '/api/employees', '/api/reports/tripsheets?from=2024-01-01&to=2024-12-31', '/api/audit', '/api/dashboard/today']) {
      await m1.get(url).expect(403);
    }
  });

  it('lists their own parcels by default and every manager\'s with scope=all', async () => {
    const { m1, m2 } = await setup();
    const mine = (await m1.post('/api/parcels').send(body()).expect(201)).body.id as number;
    const theirs = (await m2.post('/api/parcels').send(body({ consigneeName: 'OTHER' })).expect(201)).body.id as number;

    expect((await m1.get('/api/parcels').expect(200)).body.rows.map((r: { id: number }) => r.id)).toEqual([mine]);
    const all = (await m1.get('/api/parcels?scope=all').expect(200)).body;
    expect(all.total).toBe(3); // the seeded parcel too
    const row = (id: number) => all.rows.find((r: { id: number }) => r.id === id);
    expect(row(mine)).toMatchObject({ mine: true, addedBy: M1.email });
    expect(row(theirs)).toMatchObject({ mine: false, addedBy: M2.email });
    expect(row(1)).toMatchObject({ mine: false, addedBy: '' });
  });

  it('may open any parcel, but changes and deletes only the ones they entered', async () => {
    const { m1, m2 } = await setup();
    const mine = (await m1.post('/api/parcels').send(body()).expect(201)).body.id as number;
    const theirs = (await m2.post('/api/parcels').send(body({ consigneeName: 'OTHER' })).expect(201)).body.id as number;

    await m1.get(`/api/parcels/${mine}`).expect(200);
    await m1.get(`/api/parcels/${theirs}`).expect(200);
    await m1.get('/api/parcels/1').expect(200);
    await m1.put('/api/parcels/1').send(body()).expect(404);
    await m1.delete('/api/parcels/1').expect(404);
    await m1.put(`/api/parcels/${theirs}`).send(body()).expect(404);
    await m1.delete(`/api/parcels/${theirs}`).expect(404);
    await m1.put(`/api/parcels/${mine}`).send(body({ freight: 200 })).expect(200);
    await m1.delete(`/api/parcels/${mine}`).expect(204);
  });

  it('Day Book covers only their own parcels, admin sees everything', async () => {
    const { m1, m2, admin } = await setup();
    await m1.post('/api/parcels').send(body()).expect(201);
    await m2.post('/api/parcels').send(body()).expect(201);
    const q = '?from=2024-01-01&to=2024-12-31';
    expect((await m1.get(`/api/reports/daybook${q}`)).body.totalParcels).toBe(1);
    expect((await m1.get(`/api/reports/daybook/parcels${q}`)).body.rows).toHaveLength(1);
    expect((await admin.get(`/api/reports/daybook${q}`)).body.totalParcels).toBe(3);
  });

  it('logs every create, change and delete with who did it and the before / after', async () => {
    const { m1, audit } = await setup();
    const id = (await m1.post('/api/parcels').send(body()).expect(201)).body.id as number;
    await m1.put(`/api/parcels/${id}`).send(body({ freight: 200 })).expect(200);
    await m1.delete(`/api/parcels/${id}`).expect(204);
    const rows = audit.rows.filter((r) => r.entity === 'parcel');
    expect(rows.map((r) => r.action)).toEqual(['create', 'update', 'delete']);
    expect(rows.every((r) => r.actorName === M1.email && r.entityId === id)).toBe(true);
    expect(rows[1]?.details).toMatchObject({ before: { freight: 100 }, after: { freight: 200 } });
  });

  it('does not log admin changes, and the admin reads the log filtered by manager', async () => {
    const { m1, m2, admin, audit } = await setup();
    await admin.post('/api/parcels').send(body()).expect(201);
    expect(audit.rows.filter((r) => r.entity === 'parcel')).toHaveLength(0);
    await m1.post('/api/parcels').send(body()).expect(201);
    await m2.post('/api/parcels').send(body()).expect(201);
    const all = await admin.get('/api/audit?entity=parcel').expect(200);
    expect(all.body.total).toBe(2);
    const one = await admin.get('/api/audit?actorId=11').expect(200);
    expect(one.body.rows.every((r: { actorId: number }) => r.actorId === 11)).toBe(true);
    expect((await admin.get('/api/audit/actors').expect(200)).body).toHaveLength(2);
    await m1.get('/api/audit').expect(403);
  });

  describe('cities, customers and materials are shared', () => {
    const customer = { name: 'RAJU', phone: '9000000000', phone1: '', email: '', landmark: 'Temple', city: 'Pune' };

    it('every manager sees what another added, and may edit it, but nobody except admin deletes', async () => {
      const { m1, m2 } = await setup();
      const city = (await m1.post('/api/cities').send({ name: 'KITTUR' }).expect(201)).body.id as number;
      const mat = (await m1.post('/api/materials').send({ name: 'BOX' }).expect(201)).body.id as number;
      const mem = (await m1.post('/api/members').send(customer).expect(201)).body.id as number;

      expect((await m2.get('/api/cities').expect(200)).body).toHaveLength(1);
      expect((await m2.get('/api/materials').expect(200)).body).toHaveLength(1);
      expect((await m2.get('/api/members').expect(200)).body).toHaveLength(1);

      await m2.put(`/api/cities/${city}`).send({ name: 'KITTUR2' }).expect(200);
      await m2.put(`/api/materials/${mat}`).send({ name: 'BAG' }).expect(200);
      await m2.get(`/api/members/${mem}`).expect(200);
      await m2.put(`/api/members/${mem}`).send({ ...customer, name: 'RAJU K' }).expect(200);

      await m2.delete(`/api/cities/${city}`).expect(403);
      await m2.delete(`/api/materials/${mat}`).expect(403);
      await m2.delete(`/api/members/${mem}`).expect(403);
    });

    it('shows managers who added each one, and the admin also who changed it last', async () => {
      const { m1, m2, admin } = await setup();
      const mat = (await m1.post('/api/materials').send({ name: 'BOX' }).expect(201)).body.id as number;
      await m2.put(`/api/materials/${mat}`).send({ name: 'BAG' }).expect(200);
      // A manager only sees who added it; the admin also sees who changed it last.
      expect((await m2.get('/api/materials')).body[0]).toMatchObject({ name: 'BAG', addedBy: M1.email, updatedBy: '', updatedAt: '' });
      expect((await admin.get('/api/materials')).body[0]).toMatchObject({ name: 'BAG', addedBy: M1.email, updatedBy: M2.email });
    });

    it('writes the log with before and after, and still hides tripsheets', async () => {
      const { m1, m2, audit } = await setup();
      const id = (await m1.post('/api/cities').send({ name: 'KITTUR' }).expect(201)).body.id as number;
      await m2.put(`/api/cities/${id}`).send({ name: 'KITTUR2' }).expect(200);
      const rows = audit.rows.filter((r) => r.entity === 'city');
      expect(rows.map((r) => [r.action, r.actorName])).toEqual([['create', M1.email], ['update', M2.email]]);
      expect(rows[1]?.details).toMatchObject({ before: { name: 'KITTUR' }, after: { name: 'KITTUR2' } });
      await m1.get('/api/groups').expect(403);
    });
  });
});
