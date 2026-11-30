import crypto from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../../src/core/db.js';
import { createIntegrationDb, RUN_DB_TESTS } from '../helpers/db.js';

import { createMySqlGroupsRepository } from '../../src/modules/groups/groups.repository.js';

describe.skipIf(!RUN_DB_TESTS)('groups repository (MySQL)', () => {
  let db: Db;
  beforeAll(() => { db = createIntegrationDb(); });
  afterAll(async () => { await db.close(); });

  it('creates, updates, manages members, cascades membership on delete', async () => {
    const repo = createMySqlGroupsRepository(db);
    const id = await repo.create({ name: `i${crypto.randomUUID().slice(0, 8)}`, description: 'd' }, '2024-01-02');
    expect(await repo.findById(id)).toMatchObject({ id, description: 'd', date: '2024-01-02' });
    expect(await repo.update(id, { name: 'int-grp', description: 'e' })).toBe(true);
    expect(await repo.addMembers(id, [900001, 900002])).toBe(2);
    expect(await repo.addMembers(id, [900002, 900003])).toBe(1);
    expect(await repo.memberIds(id)).toEqual([900001, 900002, 900003]);
    expect(await repo.removeMember(id, 900001)).toBe(true);
    await repo.dropCustomer(900002);
    expect(await repo.memberIds(id)).toEqual([900003]);
    expect(await repo.remove(id)).toBe(true);
    expect(await repo.memberIds(id)).toEqual([]);
  });
});
