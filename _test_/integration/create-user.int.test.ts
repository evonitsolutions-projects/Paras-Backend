import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../../src/core/db.js';
import { createMySqlAdminRepository } from '../../src/modules/auth/auth.repository.js';
import { createUser } from '../../migrations/scripts/create-user.js';
import { createIntegrationDb, RUN_DB_TESTS } from '../helpers/db.js';

// Requires migrations 001 (wide password) and 003 and 004.
describe.skipIf(!RUN_DB_TESTS)('db:create-user (MySQL)', () => {
  let db: Db;
  const email = `int-cu-${crypto.randomUUID()}@example.test`;
  beforeAll(() => { db = createIntegrationDb(); });
  afterAll(async () => {
    await db.exec('DELETE FROM emp_password WHERE username = ?', [email]);
    await db.close();
  });

  it('inserts a bcrypt-hashed admin, then refuses a duplicate', async () => {
    const id = await createUser(db, { username: email, role: 'admin', password: 'int-pass-123', rounds: 4 });
    const row = await createMySqlAdminRepository(db).findById(id);
    expect(row).toMatchObject({ id, username: email, role: 'admin' });
    expect(await bcrypt.compare('int-pass-123', row!.password)).toBe(true);
    await expect(createUser(db, { username: email.toUpperCase(), role: 'admin', password: 'other-pass-1', rounds: 4 })).rejects.toThrow(/already exists/);
  });

  it('refuses a driver login for an employee that does not exist', async () => {
    await expect(createUser(db, { username: `x${email}`, role: 'driver', empId: 999999999, password: 'int-pass-123', rounds: 4 })).rejects.toThrow(/No employee/);
  });
});
