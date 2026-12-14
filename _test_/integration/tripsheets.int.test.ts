import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../../src/core/db.js';
import { createMySqlTripsheetsRepository } from '../../src/modules/tripsheets/tripsheets.repository.js';
import type { AssignInput } from '../../src/modules/tripsheets/tripsheets.types.js';
import { createIntegrationDb, RUN_DB_TESTS } from '../helpers/db.js';
import { cleanup, insertVehicle, marker, parcelWrite, parcelsRepo } from './_trips.fixture.js';

describe.skipIf(!RUN_DB_TESTS)('tripsheets repository (MySQL)', () => {
  let db: Db;
  let vehicleId = 0;
  const name = marker();
  beforeAll(async () => {
    db = createIntegrationDb();
    vehicleId = await insertVehicle(db, name);
  });
  afterAll(async () => { await cleanup(db, [vehicleId], name); await db.close(); });

  const assignInput = (parcelIds: number[]): AssignInput => ({
    vehicleId, parcelIds, assignedDate: '2031-01-20', driverName: 'DRV', hamali1: 'H', hamali2: '', diesel: 2500, toll: 0, hamaliCharge: 100,
  });

  it('assign writes one row per parcel, flips parcel_status, skips taken/unknown; cancel reverses', async () => {
    const trips = createMySqlTripsheetsRepository(db);
    const parcels = parcelsRepo(db);
    const a = await parcels.insert(parcelWrite(name));
    const b = await parcels.insert(parcelWrite(name));
    const res = await trips.assign(assignInput([a, b, a, 999999999]));
    expect(res).toEqual({ assigned: [a, b], skipped: [999999999] });
    expect((await parcels.findById(a))!.parcelStatus).toBe(2);
    expect((await trips.unassignedParcels()).some((p) => p.id === a)).toBe(false);

    const again = await trips.assign(assignInput([a]));
    expect(again).toEqual({ assigned: [], skipped: [a] });

    const rows = await trips.byVehicle(vehicleId, '2031-01-20', '2031-01-20');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ diesel: 2500, driverName: 'DRV', parcel: { id: a } });
    const pg = await trips.list({ page: 1, limit: 1, sort: 'id', dir: 'desc' });
    expect(pg.rows).toHaveLength(1);
    expect(pg.total).toBeGreaterThanOrEqual(2);
    const totals = await trips.vehicleTripRows();
    expect(totals.filter((t) => t.vehicleId === vehicleId)).toHaveLength(2);

    expect(await trips.cancel(rows[0]!.id)).toBe(a);
    expect((await parcels.findById(a))!.parcelStatus).toBe(1);
    expect(await trips.cancel(rows[0]!.id)).toBeNull();
    expect(await trips.vehicleExists(vehicleId)).toBe(true);
  });

  it('tripsInRange lists rows with vehicle no + parcel; updateTrip edits only that vehicle+date in one go; 0 when none', async () => {
    const trips = createMySqlTripsheetsRepository(db);
    const parcels = parcelsRepo(db);
    const a = await parcels.insert(parcelWrite(name));
    const b = await parcels.insert(parcelWrite(name));
    const c = await parcels.insert(parcelWrite(name));
    await trips.assign({ ...assignInput([a, b]), assignedDate: '2031-02-10' });
    await trips.assign({ ...assignInput([c]), assignedDate: '2031-02-11' });

    const rows = await trips.tripsInRange('2031-02-10', '2031-02-10');
    const mine = rows.filter((r) => r.vehicleId === vehicleId);
    expect(mine.map((r) => r.parcelId)).toEqual([a, b]);
    expect(mine[0]).toMatchObject({ vehicleNo: name, driverName: 'DRV', diesel: 2500, assignedDate: '2031-02-10', parcel: { id: a } });

    const n = await trips.updateTrip({
      vehicleId, assignedDate: '2031-02-10', driverName: 'EDITED', hamali1: 'X', hamali2: 'Y', diesel: 3100.5, toll: 40, hamaliCharge: 700,
    });
    expect(n).toBe(2);
    const after = (await trips.tripsInRange('2031-02-10', '2031-02-11')).filter((r) => r.vehicleId === vehicleId);
    expect(after.filter((r) => r.assignedDate === '2031-02-10').every((r) => r.driverName === 'EDITED' && r.diesel === 3100.5 && r.toll === 40 && r.hamaliCharge === 700 && r.hamali1 === 'X')).toBe(true);
    expect(after.find((r) => r.assignedDate === '2031-02-11')).toMatchObject({ driverName: 'DRV', diesel: 2500 });
    expect(await trips.updateTrip({ vehicleId, assignedDate: '2031-03-01', driverName: 'Z', hamali1: '', hamali2: '', diesel: 1, toll: 0, hamaliCharge: 1 })).toBe(0);

    // removing one parcel (cancel) leaves the rest of the trip and frees the parcel
    const toRemove = after.find((r) => r.parcelId === a)!;
    expect(await trips.cancel(toRemove.id)).toBe(a);
    const left = (await trips.tripsInRange('2031-02-10', '2031-02-10')).filter((r) => r.vehicleId === vehicleId);
    expect(left.map((r) => r.parcelId)).toEqual([b]);
    expect((await parcels.findById(a))!.parcelStatus).toBe(1);
  });
});
