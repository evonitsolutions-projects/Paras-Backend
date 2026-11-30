import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../../src/core/db.js';
import { createMySqlDashboardRepository } from '../../src/modules/dashboard/dashboard.repository.js';
import { createIntegrationDb, RUN_DB_TESTS } from '../helpers/db.js';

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
});
