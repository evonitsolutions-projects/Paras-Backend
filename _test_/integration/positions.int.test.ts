import crypto from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../../src/core/db.js';
import { createIntegrationDb, RUN_DB_TESTS } from '../helpers/db.js';

import { createMySqlPositionsRepository } from '../../src/modules/positions/positions.repository.js';

describe.skipIf(!RUN_DB_TESTS)('positions repository (MySQL)', () => {
  let db: Db;
  beforeAll(() => { db = createIntegrationDb(); });
  afterAll(async () => { await db.close(); });

  it('stores per_day_salary as varchar but returns a number', async () => {
    const repo = createMySqlPositionsRepository(db);
    const id = await repo.create({ name: `i${crypto.randomUUID().slice(0, 8)}`, perDaySalary: 312.5 });
    expect((await repo.list()).find((p) => p.id === id)?.perDaySalary).toBe(312.5);
    expect(await repo.update(id, { name: 'int-pos', perDaySalary: 400 })).toBe(true);
    expect((await repo.list()).find((p) => p.id === id)).toEqual({ id, name: 'int-pos', perDaySalary: 400 });
    expect(await repo.remove(id)).toBe(true);
  });
});
