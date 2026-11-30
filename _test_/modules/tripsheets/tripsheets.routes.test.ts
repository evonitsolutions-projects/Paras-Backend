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
});
