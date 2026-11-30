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
});
