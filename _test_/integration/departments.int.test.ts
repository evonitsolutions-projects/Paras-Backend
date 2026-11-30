import crypto from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../../src/core/db.js';
import { createIntegrationDb, RUN_DB_TESTS } from '../helpers/db.js';

import { createMySqlDepartmentsRepository } from '../../src/modules/departments/departments.repository.js';

describe.skipIf(!RUN_DB_TESTS)('departments repository (MySQL)', () => {
  let db: Db;
  beforeAll(() => { db = createIntegrationDb(); });
  afterAll(async () => { await db.close(); });

  it('creates, renames, lists, deletes', async () => {
    const repo = createMySqlDepartmentsRepository(db);
    const id = await repo.create({ name: `i${crypto.randomUUID().slice(0, 8)}` });
    expect(await repo.update(id, { name: 'renamed-int' })).toBe(true);
    expect((await repo.list()).find((d) => d.id === id)).toEqual({ id, name: 'renamed-int' });
    expect(await repo.remove(id)).toBe(true);
    expect(await repo.remove(id)).toBe(false);
  });
});
