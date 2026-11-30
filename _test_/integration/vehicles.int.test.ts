import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db, Queryable } from '../../src/core/db.js';
import { createIntegrationDb, inRolledBackTx, RUN_DB_TESTS } from '../helpers/db.js';

/** Db view over a transaction: nested tx() just reuses it, so everything rolls back at the end. */
const asDb = (q: Queryable): Db => ({ ...q, tx: (fn) => fn(q), close: async () => undefined });

import { createMySqlVehiclesRepository } from '../../src/modules/vehicles/vehicles.repository.js';
import type { VehicleInput } from '../../src/modules/vehicles/vehicles.types.js';

const input: VehicleInput = {
  vehicleNo: 'INT-TEST-1', chesisNo: 'CH', ownerName: 'Owner', type: 'Tempo', brand: 'B', mobile: '9999999999', capacity: '1T',
  rcBook: 'rc.pdf', license: 'l.pdf', insurance: 'i.pdf', puc: 'p.pdf', registerDate: '2025-05-05', availableStatus: 1,
  rcEx: '2026-01-01', licenseEx: '2026-02-01', insuranceEx: '2026-03-01', pucEx: '2026-04-01',
};

describe.skipIf(!RUN_DB_TESTS)('vehicles repository (MySQL)', () => {
  let db: Db;
  beforeAll(() => { db = createIntegrationDb(); });
  afterAll(async () => { await db.close(); });

  it('creates, reads, filters, updates, deletes and manages types', async () => {
    await inRolledBackTx(db, async (q) => {
      const repo = createMySqlVehiclesRepository(asDb(q));
      const id = await repo.create(input);
      expect(await repo.get(id)).toMatchObject({ vehicleNo: 'INT-TEST-1', availableStatus: 1, rcEx: '2026-01-01' });
      expect((await repo.list({ from: '2025-05-05', to: '2025-05-05', availableStatus: 1 })).some((v) => v.id === id)).toBe(true);
      expect(await repo.update(id, { ...input, ownerName: 'New', availableStatus: 2 })).toBe(true);
      expect(await repo.get(id)).toMatchObject({ ownerName: 'New', availableStatus: 2 });
      expect(await repo.get(0)).toBeNull();
      const typeId = await repo.createType('INT-TYPE');
      expect(await repo.findTypeByName('INT-TYPE')).toEqual({ id: typeId, name: 'INT-TYPE' });
      expect(await repo.findTypeByName("x' OR 1=1 --")).toBeNull();
      expect(await repo.remove(id)).toBe(true);
      expect(await repo.remove(id)).toBe(false);
    });
  });
});
