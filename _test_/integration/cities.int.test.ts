import crypto from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../../src/core/db.js';
import { createIntegrationDb, RUN_DB_TESTS } from '../helpers/db.js';

import { createMySqlCitiesRepository } from '../../src/modules/cities/cities.repository.js';

describe.skipIf(!RUN_DB_TESTS)('cities repository (MySQL)', () => {
  let db: Db;
  beforeAll(() => { db = createIntegrationDb(); });
  afterAll(async () => { await db.close(); });

  it('creates, finds by name case-insensitively, renames, deletes', async () => {
    const repo = createMySqlCitiesRepository(db);
    const name = `I${crypto.randomUUID().slice(0, 8)}`;
    const id = await repo.create({ name });
    expect(await repo.findByName(name.toLowerCase())).toEqual({ id, name });
    expect(await repo.update(id, { name: name + 'x' })).toBe(true);
    expect((await repo.list()).some((c) => c.id === id)).toBe(true);
    expect(await repo.remove(id)).toBe(true);
    expect(await repo.findByName(name)).toBeNull();
  });
});
