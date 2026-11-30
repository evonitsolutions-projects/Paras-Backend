import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../../src/core/db.js';
import type { ParcelListQuery } from '../../src/modules/parcels/parcels.types.js';
import { createIntegrationDb, RUN_DB_TESTS } from '../helpers/db.js';
import { cleanup, marker, parcelWrite, parcelsRepo } from './_trips.fixture.js';

const q = (over: Partial<ParcelListQuery> = {}): ParcelListQuery => ({ page: 1, limit: 25, sort: 'id', dir: 'desc', ...over });

describe.skipIf(!RUN_DB_TESTS)('parcels repository (MySQL)', () => {
  let db: Db;
  const name = marker();
  beforeAll(() => { db = createIntegrationDb(); });
  afterAll(async () => { await cleanup(db, [], name); await db.close(); });

  it('insert / findById round-trips money as numbers and the 3-slot strings', async () => {
    const repo = parcelsRepo(db);
    const id = await repo.insert(parcelWrite(name));
    expect(await repo.findById(id)).toMatchObject({ id, consignorName: name, freight: 100, total: 138, amtPending: 88, material: 'DAG,,', noOfPackage: '3,2,', parcelStatus: 1, statusOfAmount: 1, toCity: 'INTCITY' });
  });

  it('update keeps parcel_status; list filters by date range and search overrides it', async () => {
    const repo = parcelsRepo(db);
    const id = await repo.insert(parcelWrite(name, { date: '2031-02-01' }));
    await db.exec("UPDATE parcel SET parcel_status = '2' WHERE parcel_id = ?", [id]);
    expect(await repo.update(id, parcelWrite(name, { date: '2031-02-01', total: 10, amtPending: 10, statusOfAmount: 2 }))).toBe(true);
    expect(await repo.findById(id)).toMatchObject({ total: 10, parcelStatus: 2, statusOfAmount: 2 });
    const byDate = await repo.list(q({ from: '2031-02-01', to: '2031-02-01' }));
    expect(byDate.rows.some((r) => r.id === id)).toBe(true);
    const bySearch = await repo.list(q({ from: '2000-01-01', to: '2000-01-02', search: name }));
    expect(bySearch.total).toBeGreaterThanOrEqual(2);
    const sorted = await repo.list(q({ search: name, sort: 'total', dir: 'asc' }));
    expect(sorted.rows[0]!.total).toBeLessThanOrEqual(sorted.rows.at(-1)!.total);
  });

  it('remove cascades tripsheet rows in one transaction', async () => {
    const repo = parcelsRepo(db);
    const id = await repo.insert(parcelWrite(name));
    await db.exec(
      `INSERT INTO add_tripsheet (fk_vehicle_id, fk_parcel_id, status, assigned_date, driverName, hamali1, hamali2, diesel, toll, hamali_charge, deliverystatus, advance, reason, cDate, url)
       VALUES (0, ?, '', '2031-01-15', 'D', '', '', '0', '0', '0', 0, '0', '', '2031-01-15', '')`,
      [id],
    );
    expect(await repo.remove(id)).toBe(true);
    expect(await db.query('SELECT id FROM add_tripsheet WHERE fk_parcel_id = ?', [id])).toHaveLength(0);
    expect(await repo.findById(id)).toBeNull();
    expect(await repo.remove(id)).toBe(false);
  });
});
