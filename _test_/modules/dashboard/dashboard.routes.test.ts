import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { buildTestApp } from '../../helpers/testApp.js';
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
  });
  it('returns the four tile counts', async () => {
    const res = await (await setup().agent()).get('/api/dashboard').expect(200);
    expect(res.body).toEqual({ parcels: 120, staff: 8, vehicles: 5, customers: 40 });
  });
  it('returns expiry rows', async () => {
    const res = await (await setup().agent()).get('/api/dashboard/expiry').expect(200);
    expect(res.body).toEqual([row]);
  });
});
