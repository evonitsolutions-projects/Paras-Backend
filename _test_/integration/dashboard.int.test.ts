import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db, Queryable } from '../../src/core/db.js';
import { createMySqlDashboardRepository } from '../../src/modules/dashboard/dashboard.repository.js';
import { createMySqlTripsheetsRepository } from '../../src/modules/tripsheets/tripsheets.repository.js';
import { createIntegrationDb, inRolledBackTx, RUN_DB_TESTS } from '../helpers/db.js';
import { insertVehicle, marker, parcelWrite, parcelsRepo } from './_trips.fixture.js';

/** A Db whose every statement (and nested tx) runs on one open transaction connection. */
const onTx = (q: Queryable): Db => ({ ...q, tx: (fn) => fn(q), close: async () => {} });

describe.skipIf(!RUN_DB_TESTS)('dashboard repository (MySQL)', () => {
  let db: Db;
  beforeAll(() => { db = createIntegrationDb(); });
  afterAll(async () => { await db.close(); });

  it('returns numeric counts and expiry rows', async () => {
    const repo = createMySqlDashboardRepository(db);
    const c = await repo.counts();
    for (const v of Object.values(c)) expect(typeof v).toBe('number');
    const rows = await repo.expiry();
    for (const r of rows) expect(r.rcEx === '' || /^\d{4}-\d{2}-\d{2}$/.test(r.rcEx)).toBe(true);
  });

  it('today(date): distinct vehicles + rows assigned on that date, and all unassigned parcels (rolled back)', async () => {
    // Inside one REPEATABLE READ transaction: the first read fixes the snapshot, so concurrent suites cannot skew the deltas.
    await inRolledBackTx(db, async (q) => {
      const tdb = onTx(q);
      const dash = createMySqlDashboardRepository(tdb);
      const day = `2039-0${1 + Math.floor(Math.random() * 9)}-1${Math.floor(Math.random() * 9)}`;
      const before = await dash.today(day);
      expect(before).toEqual({ tripsToday: 0, lrLoaded: 0, lrWaiting: expect.any(Number) });

      const name = marker();
      const parcels = parcelsRepo(tdb);
      const ids = [];
      for (let i = 0; i < 5; i++) ids.push(await parcels.insert(parcelWrite(name)));
      const v1 = await insertVehicle(tdb, `${name}A`);
      const v2 = await insertVehicle(tdb, `${name}B`);
      const trips = createMySqlTripsheetsRepository(tdb);
      const input = { assignedDate: day, driverName: 'DRV', hamali1: '', hamali2: '', diesel: 1, toll: 0, hamaliCharge: 0 };
      await trips.assign({ ...input, vehicleId: v1, parcelIds: [ids[0]!, ids[1]!] });
      await trips.assign({ ...input, vehicleId: v2, parcelIds: [ids[2]!] });
      await trips.assign({ ...input, vehicleId: v2, parcelIds: [ids[3]!], assignedDate: '2038-01-01' });

      const after = await dash.today(day);
      expect(after).toEqual({ tripsToday: 2, lrLoaded: 3, lrWaiting: before.lrWaiting + 1 });
      for (const v of Object.values(after)) expect(typeof v).toBe('number');
      expect(await dash.today("2039-01-01' OR '1'='1")).toEqual({ tripsToday: 0, lrLoaded: 0, lrWaiting: after.lrWaiting });
    });
  });
});
