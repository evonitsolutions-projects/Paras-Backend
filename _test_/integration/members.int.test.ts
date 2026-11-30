import crypto from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../../src/core/db.js';
import { createIntegrationDb, RUN_DB_TESTS } from '../helpers/db.js';

import { createMySqlMembersRepository } from '../../src/modules/members/members.repository.js';

describe.skipIf(!RUN_DB_TESTS)('members repository (MySQL)', () => {
  let db: Db;
  const marker = `int-${crypto.randomUUID().slice(0, 8)}`;
  const ids: number[] = [];
  beforeAll(() => { db = createIntegrationDb(); });
  afterAll(async () => {
    for (const id of ids) await db.exec('DELETE FROM add_customer WHERE id = ?', [id]);
    await db.close();
  });

  it('creates (email saved), finds, updates, deletes', async () => {
    const repo = createMySqlMembersRepository(db);
    const input = { name: marker, phone: '9876543210', phone1: '', email: 'a@b.co', landmark: 'L', city: 'C' };
    const id = await repo.create(input);
    ids.push(id);
    expect(await repo.findById(id)).toEqual({ id, ...input, state: '', pincode: '' });
    expect(await repo.update(id, { ...input, city: 'D' })).toBe(true);
    expect((await repo.findById(id))?.city).toBe('D');
    expect((await repo.list()).some((m) => m.id === id)).toBe(true);
    expect(await repo.remove(id)).toBe(true);
    expect(await repo.findById(id)).toBeNull();
    expect(await repo.remove(id)).toBe(false);
  });

  it('treats injection text as data', async () => {
    const repo = createMySqlMembersRepository(db);
    const id = await repo.create({ name: "x'); DROP TABLE add_customer; --" + marker.slice(0, 10), phone: '', phone1: '', email: '', landmark: 'L', city: '' });
    ids.push(id);
    expect(await repo.findById(id)).not.toBeNull();
  });
});
