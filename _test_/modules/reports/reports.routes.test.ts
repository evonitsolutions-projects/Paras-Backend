import request from 'supertest';
import { describe, expect, it } from 'vitest';
import type { Tripsheet } from '../../../src/modules/tripsheets/tripsheets.types.js';
import { buildTestApp } from '../../helpers/testApp.js';
import { createMemoryDb, createMemoryParcelsRepository, makeParcel } from '../parcels/parcels.memory.js';
import { createMemoryReportsRepository } from './reports.memory.js';

const trip = (id: number, vehicleId: number, parcelId: number, assignedDate: string, over: Partial<Tripsheet> = {}): Tripsheet => ({
  id, vehicleId, parcelId, assignedDate, driverName: 'D', hamali1: 'H1', hamali2: '', diesel: 100, toll: 20, hamaliCharge: 50, ...over,
});

async function setup() {
  const db = createMemoryDb({
    parcels: [
      makeParcel({ id: 1, date: '2024-04-01', consignorName: 'ACME', toCity: 'PUNE', noOfPackage: '3,2,', total: 220, crossAmount: 10, statusOfAmount: 1 }),
      makeParcel({ id: 2, date: '2024-04-02', consignorName: 'ACME', toCity: 'GOA', noOfPackage: '1,,', total: 150, crossAmount: 0, statusOfAmount: 2 }),
      makeParcel({ id: 3, date: '2024-04-03', consignorName: 'OTHER <&>', toCity: 'PUNE', noOfPackage: '4,,', total: 100, crossAmount: 5, statusOfAmount: 2 }),
      makeParcel({ id: 4, date: '2024-05-01', consignorName: 'ACME', toCity: 'PUNE', noOfPackage: '', total: 50, crossAmount: 1, statusOfAmount: 1 }),
    ],
    vehicles: [
      { id: 1, vehicleNo: 'KA01', ownerName: 'OWN1', type: 'Tempo', mobile: '1' },
      { id: 2, vehicleNo: 'KA02', ownerName: 'OWN2', type: '407', mobile: '2' },
    ],
    trips: [
      trip(1, 1, 1, '2024-04-05'),
      trip(2, 1, 2, '2024-04-06', { driverName: 'LAST', diesel: 300, toll: 40, hamaliCharge: 60 }),
      trip(3, 2, 3, '2024-04-05'),
      trip(4, 1, 4, '2024-06-01'),
    ],
  });
  const t = buildTestApp({ repos: { parcels: createMemoryParcelsRepository(db), reports: createMemoryReportsRepository(db) } });
  return { ...t, db, api: await t.agent() };
}
const R = '?from=2024-04-01&to=2024-04-30';

describe('/api/reports', () => {
  it('requires auth', async () => {
    const { app } = await setup();
    await request(app).get(`/api/reports/daybook${R}`).expect(401);
    await request(app).get(`/api/reports/cross/export?name=A&from=2024-04-01&to=2024-04-30`).expect(401);
  });

  it('validates the date range', async () => {
    const { api } = await setup();
    await api.get('/api/reports/daybook').expect(422);
    await api.get('/api/reports/daybook?from=2024-04-30&to=2024-04-01').expect(422);
    await api.get('/api/reports/individual?from=2024-04-01&to=2024-04-30').expect(422);
    await api.get(`/api/reports/destination${R}`).expect(422);
  });

  it('daybook summary: count, packages (all slots) and amount; zeros when empty', async () => {
    const { api } = await setup();
    const res = await api.get(`/api/reports/daybook${R}`).expect(200);
    expect(res.body).toEqual({ from: '2024-04-01', to: '2024-04-30', totalParcels: 3, totalPackages: 10, totalAmount: 470 });
    const empty = await api.get('/api/reports/daybook?from=2030-01-01&to=2030-01-02').expect(200);
    expect(empty.body).toMatchObject({ totalParcels: 0, totalPackages: 0, totalAmount: 0 });
  });

  it('daybook drill-down lists parcels in id order with totals', async () => {
    const { api } = await setup();
    const res = await api.get(`/api/reports/daybook/parcels${R}`).expect(200);
    expect(res.body.rows.map((p: { id: number }) => p.id)).toEqual([1, 2, 3]);
    expect(res.body.totals).toEqual({ count: 3, packages: 10, amount: 470 });
  });

  it('tripsheet report: one row per vehicle in range, latest date', async () => {
    const { api } = await setup();
    const res = await api.get(`/api/reports/tripsheets${R}`).expect(200);
    expect(res.body.rows).toEqual([
      { vehicleId: 1, vehicleNo: 'KA01', totalParcels: 2, totalAmount: 370, date: '2024-04-06' },
      { vehicleId: 2, vehicleNo: 'KA02', totalParcels: 1, totalAmount: 100, date: '2024-04-05' },
    ]);
  });

  it('tripsheet detail: header from last row, Paid / To Pay / Main Total', async () => {
    const { api } = await setup();
    const res = await api.get(`/api/reports/tripsheets/1${R}`).expect(200);
    const b = res.body;
    expect(b.header).toEqual({ vehicleNo: 'KA01', owner: 'OWN1', driver: 'LAST', hamali1: 'H1', hamali2: '', diesel: 300, toll: 40, hamaliCharge: 60 });
    expect(b.lines.map((l: { parcel: { id: number }; status: string; paid: number; toPay: number }) => [l.parcel.id, l.status, l.paid, l.toPay])).toEqual([
      [1, 'To Pay', 0, 220],
      [2, 'Paid', 150, 0],
    ]);
    expect(b).toMatchObject({ crossTotal: 10, toPayTotal: 220, paidTotal: 150, total: 370, hamaliDiesel: 360, crossToll: 50, mainTotal: 370 - (360 + 10 + 40) });
    await api.get(`/api/reports/tripsheets/99${R}`).expect(404);
    const empty = await api.get('/api/reports/tripsheets/2?from=2030-01-01&to=2030-01-02').expect(200);
    expect(empty.body).toMatchObject({ lines: [], total: 0, mainTotal: 0, header: { vehicleNo: 'KA02', driver: '' } });
  });

  it('individual: exact consignor name, totals incl. paid / to pay', async () => {
    const { api } = await setup();
    const res = await api.get(`/api/reports/individual${R}&name=ACME`).expect(200);
    expect(res.body.rows.map((p: { id: number }) => p.id)).toEqual([1, 2]);
    expect(res.body.totals).toEqual({ parcels: 2, packages: 6, amount: 370, paid: 150, toPay: 220 });
    const none = await api.get(`/api/reports/individual${R}&name=ACM`).expect(200);
    expect(none.body.rows).toEqual([]);
  });

  it('destination (tripsheet assigned date): grouped per place in chosen order', async () => {
    const { api } = await setup();
    const res = await api.get(`/api/reports/destination${R}&places=PUNE&places=GOA`).expect(200);
    expect(res.body.lines.map((l: { parcel: { id: number } }) => l.parcel.id)).toEqual([1, 3, 2]);
    const rev = await api.get(`/api/reports/destination${R}&places=GOA&places=PUNE`).expect(200);
    expect(rev.body.lines.map((l: { parcel: { id: number } }) => l.parcel.id)).toEqual([2, 1, 3]);
    const one = await api.get(`/api/reports/destination${R}&places=GOA`).expect(200);
    expect(one.body.lines).toHaveLength(1);
  });

  it('new destination (parcel date): Act-Amt and totals, loaded or not', async () => {
    const { api } = await setup();
    const res = await api.get('/api/reports/new-destination?from=2024-04-01&to=2024-05-31&places=PUNE').expect(200);
    expect(res.body.rows.map((r: { parcel: { id: number }; actAmt: number }) => [r.parcel.id, r.actAmt])).toEqual([
      [1, 200], [3, 85], [4, 39],
    ]);
    expect(res.body.totals).toEqual({ cross: 16, act: 324, paid: 100, toPay: 270 });
  });

  it('cross report totals the cross amount of one consignor', async () => {
    const { api } = await setup();
    const res = await api.get(`/api/reports/cross${R}&name=ACME`).expect(200);
    expect(res.body.total).toBe(10);
    expect(res.body.rows).toHaveLength(2);
  });

  it('cross export is an .xls attachment (HTML table), HTML-escaped', async () => {
    const { api } = await setup();
    const res = await api.get(`/api/reports/cross/export${R}&name=${encodeURIComponent('OTHER <&>')}`).expect(200);
    expect(res.headers['content-type']).toMatch(/application\/vnd\.ms-excel/);
    expect(res.headers['content-disposition']).toBe('attachment; filename="cross report.xls"');
    expect(res.text).toContain('<table');
    expect(res.text).toContain('OTHER &lt;&amp;&gt;');
    expect(res.text).not.toContain('OTHER <&>');
    expect(res.text).toContain('Total Amount: Rs. 5');
  });
});
