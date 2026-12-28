import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { buildTestApp } from '../../helpers/testApp.js';
import { createMemoryDb, createMemoryParcelsRepository, makeParcel } from '../parcels/parcels.memory.js';
import { createMemoryTripsheetsRepository } from './tripsheets.memory.js';

const assign = (over: Record<string, unknown> = {}) => ({
  vehicleId: 1, parcelIds: [1, 2], assignedDate: '2024-05-01', driverName: 'UMESH', hamali1: 'N', hamali2: '', diesel: 2500, toll: 290, hamaliCharge: 2700, ...over,
});

async function setup() {
  const db = createMemoryDb({
    parcels: [makeParcel({ id: 1, noOfPackage: '3,2,' }), makeParcel({ id: 2, total: 150 }), makeParcel({ id: 3 })],
    vehicles: [{ id: 1, vehicleNo: 'KA01', ownerName: 'O', type: 'Tempo', mobile: '999' }, { id: 2, vehicleNo: 'KA02', ownerName: 'P', type: '407', mobile: '888' }],
  });
  const t = buildTestApp({ repos: { parcels: createMemoryParcelsRepository(db), tripsheets: createMemoryTripsheetsRepository(db) } });
  return { ...t, db, api: await t.agent() };
}

describe('/api/tripsheets', () => {
  it('requires auth', async () => {
    const { app } = await setup();
    await request(app).get('/api/tripsheets/unassigned').expect(401);
    await request(app).post('/api/tripsheets').send(assign()).expect(401);
    await request(app).delete('/api/tripsheets/1').expect(401);
  });

  it('GET /employees lists every employee by name (the hamali picker)', async () => {
    const db = createMemoryDb({ drivers: [{ id: 7, name: 'UMESH PATIL' }] });
    db.helpers = [{ id: 9, name: 'BASU HAMAL' }];
    const t = buildTestApp({ repos: { tripsheets: createMemoryTripsheetsRepository(db) } });
    const res = await (await t.agent()).get('/api/tripsheets/employees').expect(200);
    expect(res.body).toEqual([{ id: 9, name: 'BASU HAMAL' }, { id: 7, name: 'UMESH PATIL' }]);
    await request(t.app).get('/api/tripsheets/employees').expect(401);
  });

  it('GET /drivers lists employees with a driver login by name', async () => {
    const db = createMemoryDb({ drivers: [{ id: 7, name: 'UMESH PATIL' }, { id: 3, name: 'AJAY KUMAR' }] });
    const t = buildTestApp({ repos: { parcels: createMemoryParcelsRepository(db), tripsheets: createMemoryTripsheetsRepository(db) } });
    const res = await (await t.agent()).get('/api/tripsheets/drivers').expect(200);
    expect(res.body).toEqual([{ id: 3, name: 'AJAY KUMAR' }, { id: 7, name: 'UMESH PATIL' }]);
    await request(t.app).get('/api/tripsheets/drivers').expect(401);
  });

  it('GET /drivers?q= and /employees?q= narrow the list by what was typed (case-insensitive contains)', async () => {
    const db = createMemoryDb({ drivers: [{ id: 7, name: 'UMESH PATIL' }, { id: 3, name: 'AJAY KUMAR' }] });
    db.helpers = [{ id: 9, name: 'BASU HAMAL' }];
    const t = buildTestApp({ repos: { tripsheets: createMemoryTripsheetsRepository(db) } });
    const api = await t.agent();
    expect((await api.get('/api/tripsheets/drivers?q=pat').expect(200)).body).toEqual([{ id: 7, name: 'UMESH PATIL' }]);
    expect((await api.get('/api/tripsheets/drivers?q=%20kumar%20').expect(200)).body).toEqual([{ id: 3, name: 'AJAY KUMAR' }]);
    expect((await api.get('/api/tripsheets/drivers?q=zzz').expect(200)).body).toEqual([]);
    expect((await api.get('/api/tripsheets/employees?q=ba').expect(200)).body).toEqual([{ id: 9, name: 'BASU HAMAL' }]);
    await api.get(`/api/tripsheets/drivers?q=${'a'.repeat(61)}`).expect(422);
  });

  it('GET /employees?position= keeps only the employees of that position (hamal lists the hamali workers)', async () => {
    const db = createMemoryDb({ drivers: [{ id: 7, name: 'UMESH PATIL' }] });
    db.helpers = [{ id: 9, name: 'BASU HAMAL', position: 'HAMAL' }, { id: 10, name: 'RAVI HAMAL', position: 'Hamali' }, { id: 11, name: 'OFFICE BOY', position: 'OFFICE' }];
    const t = buildTestApp({ repos: { tripsheets: createMemoryTripsheetsRepository(db) } });
    const api = await t.agent();
    expect((await api.get('/api/tripsheets/employees?position=hamal').expect(200)).body).toEqual([{ id: 9, name: 'BASU HAMAL' }, { id: 10, name: 'RAVI HAMAL' }]);
    expect((await api.get('/api/tripsheets/employees?position=hamal&q=ravi').expect(200)).body).toEqual([{ id: 10, name: 'RAVI HAMAL' }]);
    expect((await api.get('/api/tripsheets/employees?position=zzz').expect(200)).body).toEqual([]);
    expect((await api.get('/api/tripsheets/employees').expect(200)).body).toHaveLength(4);
  });

  it('POST / assigns one row per parcel and flips parcel_status to 2', async () => {
    const { api, db } = await setup();
    const res = await api.post('/api/tripsheets').send(assign()).expect(201);
    expect(res.body).toEqual({ assigned: [1, 2], skipped: [] });
    expect(db.trips).toHaveLength(2);
    expect(db.trips[0]).toMatchObject({ vehicleId: 1, parcelId: 1, diesel: 2500, driverName: 'UMESH' });
    expect(db.parcels.map((p) => p.parcelStatus)).toEqual([2, 2, 1]);
  });

  it('POST / skips parcels already assigned or unknown', async () => {
    const { api, db } = await setup();
    await api.post('/api/tripsheets').send(assign({ parcelIds: [1] })).expect(201);
    const res = await api.post('/api/tripsheets').send(assign({ vehicleId: 2, parcelIds: [1, 3, 99] })).expect(201);
    expect(res.body).toEqual({ assigned: [3], skipped: [1, 99] });
    expect(db.trips).toHaveLength(2);
  });

  it('POST / validates and 404s on an unknown vehicle', async () => {
    const { api } = await setup();
    await api.post('/api/tripsheets').send(assign({ parcelIds: [] })).expect(422);
    await api.post('/api/tripsheets').send(assign({ driverName: '' })).expect(422);
    await api.post('/api/tripsheets').send(assign({ diesel: 'x' })).expect(422);
    await api.post('/api/tripsheets').send(assign({ vehicleId: 99 })).expect(404);
  });

  it('GET /unassigned lists parcel_status 1 only, newest first', async () => {
    const { api } = await setup();
    await api.post('/api/tripsheets').send(assign({ parcelIds: [2] })).expect(201);
    const res = await api.get('/api/tripsheets/unassigned').expect(200);
    expect(res.body.map((p: { id: number }) => p.id)).toEqual([3, 1]);
  });

  it('DELETE /:id cancels: removes the row and returns the parcel to status 1', async () => {
    const { api, db } = await setup();
    await api.post('/api/tripsheets').send(assign({ parcelIds: [1] })).expect(201);
    const id = db.trips[0]!.id;
    const res = await api.delete(`/api/tripsheets/${id}`).expect(200);
    expect(res.body).toEqual({ parcelId: 1 });
    expect(db.trips).toHaveLength(0);
    expect(db.parcels[0]!.parcelStatus).toBe(1);
    await api.delete(`/api/tripsheets/${id}`).expect(404);
  });

  it('GET /vehicles totals packages (all slots) and amounts per vehicle', async () => {
    const { api } = await setup();
    await api.post('/api/tripsheets').send(assign()).expect(201);
    const res = await api.get('/api/tripsheets/vehicles').expect(200);
    expect(res.body).toEqual([{ vehicleId: 1, vehicleNo: 'KA01', type: 'Tempo', ownerMobile: '999', totalPackages: 8, totalAmount: 370 }]);
  });

  it('GET /vehicle/:id filters by assigned date range with embedded parcels; defaults to today', async () => {
    const { api, db } = await setup();
    await api.post('/api/tripsheets').send(assign()).expect(201);
    const hit = await api.get('/api/tripsheets/vehicle/1?from=2024-05-01&to=2024-05-01').expect(200);
    expect(hit.body).toMatchObject({ vehicleId: 1, from: '2024-05-01', to: '2024-05-01' });
    expect(hit.body.rows).toHaveLength(2);
    expect(hit.body.rows[0].parcel.id).toBe(1);
    const miss = await api.get('/api/tripsheets/vehicle/1?from=2024-06-01&to=2024-06-02').expect(200);
    expect(miss.body.rows).toEqual([]);
    const today = await api.get('/api/tripsheets/vehicle/1').expect(200);
    expect(today.body.rows).toEqual([]);
    expect(today.body.from).toBe(new Date().toISOString().slice(0, 10));
    await api.get('/api/tripsheets/vehicle/1?from=2024-06-02&to=2024-06-01').expect(422);
    expect(db.trips).toHaveLength(2);
  });

  it('GET / pages rows as { rows, total, page, limit } with an allow-listed sort', async () => {
    const { api } = await setup();
    await api.post('/api/tripsheets').send(assign({ parcelIds: [1, 2, 3] })).expect(201);
    const all = await api.get('/api/tripsheets').expect(200);
    expect(all.body).toMatchObject({ total: 3, page: 1, limit: 25 });
    expect(all.body.rows.map((r: { id: number }) => r.id)).toEqual([3, 2, 1]);
    const p2 = await api.get('/api/tripsheets?page=2&limit=2').expect(200);
    expect(p2.body).toMatchObject({ total: 3, page: 2, limit: 2 });
    expect(p2.body.rows.map((r: { id: number }) => r.id)).toEqual([1]);
    const asc = await api.get('/api/tripsheets?sort=id&dir=asc&limit=2').expect(200);
    expect(asc.body.rows.map((r: { id: number }) => r.id)).toEqual([1, 2]);
  });

  it('GET / rejects limit over 100 and unknown sort columns', async () => {
    const { api } = await setup();
    await api.get('/api/tripsheets?limit=101').expect(422);
    await api.get('/api/tripsheets?sort=id;DROP').expect(422);
  });

  describe('trips (mobile review / edit)', () => {
    const iso = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

    it('GET /trips groups rows by vehicle + date with numeric fields and parcel lines', async () => {
      const { api } = await setup();
      await api.post('/api/tripsheets').send(assign({ assignedDate: iso(-1) })).expect(201);
      await api.post('/api/tripsheets').send(assign({ vehicleId: 2, parcelIds: [3], assignedDate: iso(0), driverName: 'RAVI' })).expect(201);
      const res = await api.get('/api/tripsheets/trips').expect(200);
      expect(res.body.from).toBe(iso(-6));
      expect(res.body.to).toBe(iso(0));
      expect(res.body.trips).toHaveLength(2);
      expect(res.body.trips[0]).toMatchObject({ vehicleId: 2, vehicleNo: 'KA02', assignedDate: iso(0), driverName: 'RAVI' });
      expect(res.body.trips[1]).toEqual({
        vehicleId: 1, vehicleNo: 'KA01', assignedDate: iso(-1), driverName: 'UMESH', hamali1: 'N', hamali2: '', diesel: 2500, toll: 290,
        hamaliCharge: 2700, totalPackages: 8, totalAmount: 370,
        parcels: [
          { tripsheetId: 1, lrNo: 1, date: '2024-04-01', consignor: 'SHREE ARYAN SAREES', consignee: 'NAVIN', fromCity: 'Belgaum', toCity: 'ITAGI CROSS',
            material: 'DAG,,', packages: 5, total: 220, amtPaid: 0, amtPending: 220, statusOfAmount: 1 },
          expect.objectContaining({ tripsheetId: 2, lrNo: 2, total: 150, packages: 3 }),
        ],
      });
    });

    it('GET /trips honours from/to, excludes other dates, and limits the range to 31 days', async () => {
      const { api } = await setup();
      await api.post('/api/tripsheets').send(assign({ assignedDate: '2024-05-01' })).expect(201);
      const hit = await api.get('/api/tripsheets/trips?from=2024-05-01&to=2024-05-31').expect(200);
      expect(hit.body.trips).toHaveLength(1);
      const miss = await api.get('/api/tripsheets/trips?from=2024-05-02&to=2024-05-31').expect(200);
      expect(miss.body.trips).toEqual([]);
      await api.get('/api/tripsheets/trips?from=2024-05-01&to=2024-06-01').expect(422);
      await api.get('/api/tripsheets/trips?from=2024-05-02&to=2024-05-01').expect(422);
      await api.get('/api/tripsheets/trips?from=nope').expect(422);
      const empty = await api.get('/api/tripsheets/trips?from=&to=').expect(200);
      expect(empty.body.trips).toEqual([]);
    });

    it('PUT /trip updates every row of that vehicle + date only, and returns the trip', async () => {
      const { api, db } = await setup();
      await api.post('/api/tripsheets').send(assign()).expect(201);
      await api.post('/api/tripsheets').send(assign({ vehicleId: 2, parcelIds: [3] })).expect(201);
      const body = { vehicleId: 1, assignedDate: '2024-05-01', driverName: 'NEW DRV', hamali1: 'A', hamali2: 'B', diesel: 3000, toll: 100, hamaliCharge: 900 };
      const res = await api.put('/api/tripsheets/trip').send(body).expect(200);
      expect(res.body).toMatchObject({ vehicleId: 1, driverName: 'NEW DRV', hamali1: 'A', hamali2: 'B', diesel: 3000, toll: 100, hamaliCharge: 900 });
      expect(res.body.parcels).toHaveLength(2);
      expect(db.trips.filter((t) => t.vehicleId === 1).every((t) => t.driverName === 'NEW DRV' && t.diesel === 3000)).toBe(true);
      expect(db.trips.find((t) => t.vehicleId === 2)).toMatchObject({ driverName: 'UMESH', diesel: 2500 });
    });

    it('PUT /trip 404s with no rows and validates like assign', async () => {
      const { api } = await setup();
      const body = { vehicleId: 1, assignedDate: '2024-05-01', driverName: 'D', hamali1: '', hamali2: '', diesel: 1, toll: 0, hamaliCharge: 1 };
      await api.put('/api/tripsheets/trip').send(body).expect(404);
      await api.put('/api/tripsheets/trip').send({ ...body, driverName: '' }).expect(422);
      await api.put('/api/tripsheets/trip').send({ ...body, driverName: 'x'.repeat(31) }).expect(422);
      await api.put('/api/tripsheets/trip').send({ ...body, diesel: -1 }).expect(422);
      await api.put('/api/tripsheets/trip').send({ ...body, diesel: 'x' }).expect(422);
      await api.put('/api/tripsheets/trip').send({ ...body, assignedDate: '01-05-2024' }).expect(422);
    });

    it('removing a parcel from a trip is DELETE /:id and the trip keeps its other parcels', async () => {
      const { api, db } = await setup();
      await api.post('/api/tripsheets').send(assign()).expect(201);
      await api.delete('/api/tripsheets/1').expect(200);
      const res = await api.get('/api/tripsheets/trips?from=2024-05-01&to=2024-05-01').expect(200);
      expect(res.body.trips[0].parcels.map((p: { lrNo: number }) => p.lrNo)).toEqual([2]);
      expect(db.parcels[0]!.parcelStatus).toBe(1);
    });
  });
});
