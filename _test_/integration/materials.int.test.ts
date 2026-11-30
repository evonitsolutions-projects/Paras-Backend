import crypto from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../../src/core/db.js';
import { createIntegrationDb, RUN_DB_TESTS } from '../helpers/db.js';

import { createMySqlMaterialsRepository } from '../../src/modules/materials/materials.repository.js';

describe.skipIf(!RUN_DB_TESTS)('materials repository (MySQL)', () => {
  let db: Db;
  beforeAll(() => { db = createIntegrationDb(); });
  afterAll(async () => { await db.close(); });

  it('creates, lists, deletes', async () => {
    const repo = createMySqlMaterialsRepository(db);
    const name = `i${crypto.randomUUID().slice(0, 8)}`;
    const id = await repo.create({ name });
    expect((await repo.list()).find((m) => m.id === id)).toEqual({ id, name });
    expect(await repo.remove(id)).toBe(true);
    expect(await repo.remove(id)).toBe(false);
  });
});
