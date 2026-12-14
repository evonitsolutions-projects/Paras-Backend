import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../../src/core/db.js';
import { createMySqlAdminRepository } from '../../src/modules/auth/auth.repository.js';
import { createUser } from '../../migrations/scripts/create-user.js';
import { createIntegrationDb, RUN_DB_TESTS } from '../helpers/db.js';

// Requires migrations 001 (wide password) and 003 (admin.role).
describe.skipIf(!RUN_DB_TESTS)('db:create-user (MySQL)', () => {
  let db: Db;
  const email = `int-cu-${crypto.randomUUID()}@example.test`;
  beforeAll(() => { db = createIntegrationDb(); });
  afterAll(async () => {
    await db.exec('DELETE FROM admin WHERE email = ?', [email]);
    await db.close();
  });

  it('inserts a bcrypt-hashed user with the role, then refuses a duplicate', async () => {
    const id = await createUser(db, { email, role: 'trip_assigner', password: 'int-pass-123', rounds: 4 });
    const row = await createMySqlAdminRepository(db).findById(id);
    expect(row).toMatchObject({ id, email, role: 'trip_assigner' });
    expect(await bcrypt.compare('int-pass-123', row!.password)).toBe(true);
    await expect(createUser(db, { email, role: 'admin', password: 'other-pass-1', rounds: 4 })).rejects.toThrow(/already exists/);
    await expect(createUser(db, { email: email.toUpperCase(), role: 'admin', password: 'other-pass-1', rounds: 4 })).rejects.toThrow(/already exists/);
  });
});
