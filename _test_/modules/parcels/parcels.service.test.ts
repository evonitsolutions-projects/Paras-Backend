import { describe, expect, it } from 'vitest';
import { createContainer } from '../../../src/container.js';
import { NotFoundError } from '../../../src/core/errors.js';
import { calcAmtPending, calcParcelTotal } from '../../../src/modules/parcels/parcels.calc.js';
import { joinSlots, packageCount, splitSlots } from '../../../src/modules/parcels/parcels.slots.js';
import type { ParcelInput, ParcelListQuery } from '../../../src/modules/parcels/parcels.types.js';
import { testEnv } from '../../helpers/testApp.js';
import { createMemoryDb, createMemoryParcelsRepository, makeParcel } from './parcels.memory.js';

const input = (over: Partial<ParcelInput> = {}): ParcelInput => ({
  date: '2024-05-01', consignorName: 'A', consignorPhone: '', consignorPhone1: '', consignorAddress: '', fromCity: 'Belgaum',
  consigneeName: 'B', consigneePhone: '', consigneePhone1: '', toCity: 'Pune', invoice: '', material: 'DAG,,', noOfPackage: '3,,',
  description: '', weight: '', freight: 100, hamali: 20, crossAmount: 5, otherCharges: 3, amtPaid: 50, statusOfAmount: 1, ...over,
});
const q = (over: Partial<ParcelListQuery> = {}): ParcelListQuery => ({ page: 1, limit: 25, sort: 'id', dir: 'desc', ...over });

function setup(parcels = [makeParcel({ id: 1 }), makeParcel({ id: 2, date: '2024-04-02', consigneeName: 'ZED' })]) {
  const db = createMemoryDb({ parcels, trips: [{ id: 1, vehicleId: 1, parcelId: 1, assignedDate: '2024-04-01', driverName: 'D', hamali1: '', hamali2: '', diesel: 0, toll: 0, hamaliCharge: 0 }] });
  const repo = createMemoryParcelsRepository(db);
  const svc = createContainer({ env: testEnv(), repos: { parcels: repo } }).services.parcels;
  return { svc, db };
}

describe('parcel helpers', () => {
  it('total = freight + hamali + cross + other + 10; pending = total - paid', () => {
    expect(calcParcelTotal({ freight: 100, hamali: 20, crossAmount: 5, otherCharges: 3 })).toBe(138);
    expect(calcParcelTotal({ freight: 0, hamali: 0, crossAmount: 0, otherCharges: 0 })).toBe(10);
    expect(calcAmtPending(138, 50)).toBe(88);
    expect(calcAmtPending(138, 200)).toBe(-62);
  });
  it('slots join/split/count', () => {
    expect(joinSlots(['A', 'B'])).toBe('A,B,');
    expect(splitSlots('A')).toEqual(['A', '', '']);
    expect(packageCount('3,4,')).toBe(7);
    expect(packageCount('x,,')).toBe(0);
  });
});

describe('parcels service', () => {
  it('create computes total and pending server-side and starts unassigned', async () => {
    const { svc } = setup();
    const p = await svc.create(input());
    expect(p).toMatchObject({ id: 3, total: 138, amtPending: 88, parcelStatus: 1, material: 'DAG,,' });
  });

  it('update recomputes amounts and keeps parcel status', async () => {
    const { svc, db } = setup();
    db.parcels[0]!.parcelStatus = 2;
    const p = await svc.update(1, input({ freight: 0, hamali: 0, crossAmount: 0, otherCharges: 0, amtPaid: 0 }));
    expect(p).toMatchObject({ id: 1, total: 10, amtPending: 10, parcelStatus: 2 });
  });

  it('update / get / remove of a missing parcel is NotFound', async () => {
    const { svc } = setup();
    await expect(svc.update(99, input())).rejects.toBeInstanceOf(NotFoundError);
    await expect(svc.get(99)).rejects.toBeInstanceOf(NotFoundError);
    await expect(svc.remove(99)).rejects.toBeInstanceOf(NotFoundError);
  });

  it('remove cascades tripsheet rows', async () => {
    const { svc, db } = setup();
    await svc.remove(1);
    expect(db.parcels.map((p) => p.id)).toEqual([2]);
    expect(db.trips).toHaveLength(0);
  });

  it('list: date range, search overrides dates, paging, sort', async () => {
    const { svc } = setup();
    expect((await svc.list(q({ from: '2024-04-02', to: '2024-04-02' }))).rows.map((r) => r.id)).toEqual([2]);
    const bySearch = await svc.list(q({ from: '2030-01-01', to: '2030-01-02', search: 'zed' }));
    expect(bySearch.rows.map((r) => r.id)).toEqual([2]);
    expect(bySearch.total).toBe(1);
    const page = await svc.list(q({ limit: 1, page: 2, sort: 'id', dir: 'desc' }));
    expect(page).toMatchObject({ total: 2, page: 2, limit: 1 });
    expect(page.rows.map((r) => r.id)).toEqual([1]);
    expect((await svc.list(q({ sort: 'date', dir: 'desc' }))).rows.map((r) => r.id)).toEqual([2, 1]);
  });
});
