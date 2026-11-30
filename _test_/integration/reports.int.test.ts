import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../../src/core/db.js';
import { createMySqlReportsRepository } from '../../src/modules/reports/reports.repository.js';
import { createMySqlTripsheetsRepository } from '../../src/modules/tripsheets/tripsheets.repository.js';
import { createIntegrationDb, RUN_DB_TESTS } from '../helpers/db.js';
import { cleanup, insertVehicle, marker, parcelWrite, parcelsRepo } from './_trips.fixture.js';

describe.skipIf(!RUN_DB_TESTS)('reports repository (MySQL)', () => {
  let db: Db;
  let vehicleId = 0;
  const name = marker();
  beforeAll(async () => {
    db = createIntegrationDb();
    vehicleId = await insertVehicle(db, name);
  });
  afterAll(async () => { await cleanup(db, [vehicleId], name); await db.close(); });

  it('parcel and tripsheet queries honour ranges, names, vehicles and destinations', async () => {
    const parcels = parcelsRepo(db);
    const id = await parcels.insert(parcelWrite(name, { date: '2031-03-01', toCity: 'INTCITY' }));
    await createMySqlTripsheetsRepository(db).assign({
      vehicleId, parcelIds: [id], assignedDate: '2031-03-02', driverName: 'DRV', hamali1: '', hamali2: '', diesel: 1, toll: 2, hamaliCharge: 3,
    });
    const repo = createMySqlReportsRepository(db);
    expect((await repo.parcelsInRange('2031-03-01', '2031-03-01')).some((p) => p.id === id)).toBe(true);
    expect(await repo.parcelsByConsignor(name, '2031-03-01', '2031-03-31')).toHaveLength(1);
    expect(await repo.parcelsByConsignor(name, '2031-04-01', '2031-04-30')).toHaveLength(0);
    expect(await repo.parcelsByDestination(['INTCITY'], '2031-03-01', '2031-03-31')).toHaveLength(1);
    expect(await repo.parcelsByDestination([], '2031-03-01', '2031-03-31')).toEqual([]);
    const lines = await repo.tripLines({ from: '2031-03-02', to: '2031-03-02', vehicleId });
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ vehicleNo: name, trip: { diesel: 1, toll: 2, hamaliCharge: 3 }, parcel: { id } });
    expect(await repo.tripLines({ from: '2031-03-02', to: '2031-03-02', vehicleId, places: ['NOPE'] })).toHaveLength(0);
    expect(await repo.vehicleById(vehicleId)).toEqual({ id: vehicleId, vehicleNo: name, ownerName: 'OWNER' });
    expect(await repo.vehicleById(999999999)).toBeNull();
  });
});
