import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { pino } from 'pino';
import { createTokenService } from '../../src/core/auth.js';
import type { Db } from '../../src/core/db.js';
import { createMySqlAdminRepository } from '../../src/modules/auth/auth.repository.js';
import { createAuthService, isBcryptHash } from '../../src/modules/auth/auth.service.js';
import { createIntegrationDb, RUN_DB_TESTS } from '../helpers/db.js';

// Requires migrations 001 (admin.password VARCHAR(255)) and 003 (admin.role) to be applied.
describe.skipIf(!RUN_DB_TESTS)('admin repository + auth service (MySQL)', () => {
  let db: Db;
  const email = `int-${crypto.randomUUID()}@example.test`;
  let id = 0;

  beforeAll(async () => {
    db = createIntegrationDb();
    id = (await db.exec('INSERT INTO emp_password (username, password) VALUES (?, ?)', [email, 'plain-pass'])).insertId;
  });

  afterAll(async () => {
    await db.exec('DELETE FROM emp_password WHERE username = ?', [email]);
    await db.close();
  });

  it('finds the admin by email and id', async () => {
    const repo = createMySqlAdminRepository(db);
    expect(await repo.findByUsername(email)).toEqual({ id, username: email, password: 'plain-pass', role: 'admin' });
    expect(await repo.findById(id)).toMatchObject({ id, username: email });
    expect(await repo.findByUsername("' OR 1=1 -- ")).toBeNull();
  });

  it('upgrades a legacy plaintext password to bcrypt on first login', async () => {
    const repo = createMySqlAdminRepository(db);
    const service = createAuthService({
      admin: repo,
      tokens: createTokenService({ secret: 'i'.repeat(48), expiresIn: '1h' }),
      logger: pino({ level: 'silent' }),
      bcryptRounds: 4,
    });
    await service.login(email, 'plain-pass');
    const stored = (await repo.findById(id))!.password;
    expect(isBcryptHash(stored)).toBe(true);
    expect(await bcrypt.compare('plain-pass', stored)).toBe(true);
  });

  it('reads the role column (defaults to admin, trip_assigner round-trips)', async () => {
    const repo = createMySqlAdminRepository(db);
    expect((await repo.findById(id))!.role).toBe('admin');
    await db.exec("UPDATE emp_password SET role = 'trip_assigner' WHERE id = ?", [id]);
    expect((await repo.findByUsername(email))!.role).toBe('trip_assigner');
  });
});
