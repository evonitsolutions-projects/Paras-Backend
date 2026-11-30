import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { buildTestApp } from '../../helpers/testApp.js';
import { createMemoryDb, createMemoryParcelsRepository, makeParcel } from './parcels.memory.js';

const body = (over: Record<string, unknown> = {}) => ({
  date: '2024-05-01', consignorName: 'A', consigneeName: 'B', toCity: 'Pune', material: 'DAG', noOfPackage: '3',
  freight: 100, hamali: 20, crossAmount: 5, otherCharges: 3, amtPaid: 50, statusOfAmount: 1, ...over,
});

async function setup() {
  const db = createMemoryDb({ parcels: [makeParcel({ id: 1 }), makeParcel({ id: 2, consigneeName: 'ZED' })] });
  const t = buildTestApp({ repos: { parcels: createMemoryParcelsRepository(db) } });
  return { ...t, db, api: await t.agent() };
}

describe('/api/parcels', () => {
  it('requires auth', async () => {
    const { app } = await setup();
    await request(app).get('/api/parcels').expect(401);
    await request(app).delete('/api/parcels/1').expect(401);
  });

  it('GET / pages with defaults and validates sort allow-list', async () => {
    const { api } = await setup();
    const res = await api.get('/api/parcels').expect(200);
    expect(res.body).toMatchObject({ total: 2, page: 1, limit: 25 });
    expect(res.body.rows.map((r: { id: number }) => r.id)).toEqual([2, 1]);
    const bad = await api.get('/api/parcels?sort=parcel_id;DROP').expect(422);
    expect(bad.body.error.code).toBe('VALIDATION_ERROR');
    await api.get('/api/parcels?from=nope').expect(422);
    await api.get('/api/parcels?from=&to=&search=').expect(200);
  });

  it('POST / creates with server-computed totals and normalised slots', async () => {
    const { api } = await setup();
    const res = await api.post('/api/parcels').send(body()).expect(201);
    expect(res.body).toMatchObject({ id: 3, total: 138, amtPending: 88, parcelStatus: 1, material: 'DAG,,', noOfPackage: '3,,', fromCity: 'Belgaum' });
    await api.get('/api/parcels/3').expect(200);
  });

  it('POST / ignores client supplied total', async () => {
    const { api } = await setup();
    const res = await api.post('/api/parcels').send(body({ total: 1, amtPending: 1, parcelStatus: 2 })).expect(201);
    expect(res.body).toMatchObject({ total: 138, parcelStatus: 1 });
  });

  it('POST / validates', async () => {
    const { api } = await setup();
    await api.post('/api/parcels').send(body({ consignorName: '' })).expect(422);
    await api.post('/api/parcels').send(body({ statusOfAmount: 3 })).expect(422);
    await api.post('/api/parcels').send(body({ freight: -1 })).expect(422);
    await api.post('/api/parcels').send(body({ freight: 12345678901 })).expect(422);
    await api.post('/api/parcels').send(body({ consignorPhone: '123' })).expect(422);
    await api.post('/api/parcels').send(body({ material: 'A,B,C,D' })).expect(422);
    await api.post('/api/parcels').send(body({ date: '2024-02-31' })).expect(422);
  });

  it('POST / accepts values that did not fit the legacy column widths', async () => {
    const { api } = await setup();
    await api.post('/api/parcels').send(body({ material: 'Steel Pipes,Rice Bags,', freight: 123456 })).expect(201);
  });

  it('PUT /:id updates, 404 when missing', async () => {
    const { api } = await setup();
    const res = await api.put('/api/parcels/1').send(body({ freight: 0, hamali: 0, crossAmount: 0, otherCharges: 0, amtPaid: 0 })).expect(200);
    expect(res.body).toMatchObject({ id: 1, total: 10 });
    await api.put('/api/parcels/99').send(body()).expect(404);
    await api.put('/api/parcels/abc').send(body()).expect(422);
  });

  it('DELETE /:id removes and cascades; 404 when missing', async () => {
    const { api, db } = await setup();
    db.trips.push({ id: 1, vehicleId: 1, parcelId: 1, assignedDate: '2024-04-01', driverName: '', hamali1: '', hamali2: '', diesel: 0, toll: 0, hamaliCharge: 0 });
    await api.delete('/api/parcels/1').expect(204);
    expect(db.trips).toHaveLength(0);
    await api.delete('/api/parcels/1').expect(404);
  });
});
