import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { buildTestApp } from '../../helpers/testApp.js';
import { localYmd } from '../../../src/core/dates.js';
import { createMemoryDb, makeParcel } from '../parcels/parcels.memory.js';
import { createMemoryDashboardRepository } from './dashboard.memory.js';

const row = { id: 3, vehicleNo: 'MH12AB1234', ownerName: 'Om', rcEx: '2027-01-01', rcBook: 'v/rc.pdf', insuranceEx: '2026-12-01', insurance: 'v/ins.pdf', licenseEx: '', license: '', pucEx: '2026-11-30', puc: 'v/puc.pdf' };

function setup() {
  const dashboard = createMemoryDashboardRepository({ parcels: 120, staff: 8, vehicles: 5, customers: 40 }, [row]);
  return buildTestApp({ repos: { dashboard } });
}

describe('/api/dashboard', () => {
  it('requires auth', async () => {
    await request(setup().app).get('/api/dashboard').expect(401);
    await request(setup().app).get('/api/dashboard/expiry').expect(401);
    await request(setup().app).get('/api/dashboard/today').expect(401);
  });
  it('returns the four tile counts', async () => {
    const res = await (await setup().agent()).get('/api/dashboard').expect(200);
    expect(res.body).toEqual({ parcels: 120, staff: 8, vehicles: 5, customers: 40 });
  });
  it('returns expiry rows', async () => {
    const res = await (await setup().agent()).get('/api/dashboard/expiry').expect(200);
    expect(res.body).toEqual([row]);
  });

  it('GET /today returns today\'s trip and LR numbers (numbers, server-local date)', async () => {
    const today = localYmd();
    const db = createMemoryDb({
      parcels: [makeParcel({ id: 1, parcelStatus: 2 }), makeParcel({ id: 2, parcelStatus: 2 }), makeParcel({ id: 3, parcelStatus: 1 })],
      trips: [
        { id: 1, vehicleId: 4, parcelId: 1, assignedDate: today, driverName: 'D', hamali1: '', hamali2: '', diesel: 0, toll: 0, hamaliCharge: 0 },
        { id: 2, vehicleId: 4, parcelId: 2, assignedDate: today, driverName: 'D', hamali1: '', hamali2: '', diesel: 0, toll: 0, hamaliCharge: 0 },
        { id: 3, vehicleId: 5, parcelId: 7, assignedDate: '2001-01-01', driverName: 'D', hamali1: '', hamali2: '', diesel: 0, toll: 0, hamaliCharge: 0 },
      ],
    });
    const { agent } = buildTestApp({ repos: { dashboard: createMemoryDashboardRepository(undefined, undefined, db) } });
    const res = await (await agent()).get('/api/dashboard/today').expect(200);
    expect(res.body).toEqual({ date: today, tripsToday: 1, lrLoaded: 2, lrWaiting: 1 });
    expect(res.body.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
