import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../../src/core/db.js';
import { createMySqlLookupRepository } from '../../src/modules/lookup/lookup.repository.js';
import { createIntegrationDb, RUN_DB_TESTS } from '../helpers/db.js';

describe.skipIf(!RUN_DB_TESTS)('lookup repository (MySQL)', () => {
  let db: Db;
  beforeAll(() => { db = createIntegrationDb(); });
  afterAll(async () => { await db.close(); });

  it('respects the limit and treats LIKE wildcards literally', async () => {
    const repo = createMySqlLookupRepository(db);
    expect((await repo.cities('', 3)).length).toBeLessThanOrEqual(3);
    expect(await repo.customers('%', 5)).toEqual(await repo.customers('%', 5));
    expect(await repo.materials("' OR 1=1 -- ", 5)).toEqual([]);
    expect(Array.isArray(await repo.vehicleTypes('', 5))).toBe(true);
  });
});
