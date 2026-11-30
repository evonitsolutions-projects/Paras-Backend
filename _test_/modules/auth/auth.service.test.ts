import bcrypt from 'bcryptjs';
import { describe, expect, it } from 'vitest';
import { UnauthorizedError } from '../../../src/core/errors.js';
import { createAuthService, isBcryptHash } from '../../../src/modules/auth/auth.service.js';
import { createTokenService } from '../../../src/core/auth.js';
import { pino } from 'pino';
import { createMemoryAdminRepository } from './auth.memory.js';

const tokens = createTokenService({ secret: 'k'.repeat(48), expiresIn: '1h' });
const logger = pino({ level: 'silent' });

function setup(password: string) {
  const admin = createMemoryAdminRepository([{ id: 1, email: 'admin@example.test', password }]);
  const service = createAuthService({ admin, tokens, logger, bcryptRounds: 4 });
  return { admin, service };
}

describe('auth service', () => {
  it('logs in with a bcrypt-hashed password and returns a public user + token', async () => {
    const { service } = setup(bcrypt.hashSync('test-password', 4));
    const result = await service.login('admin@example.test', 'test-password');
    expect(result.user).toEqual({ id: 1, email: 'admin@example.test', username: 'admin@example.test' });
    expect(tokens.verify(result.token)).toEqual({ id: 1, email: 'admin@example.test' });
    expect(JSON.stringify(result)).not.toContain('password');
  });

  it('rejects a wrong password and an unknown email with the same 401', async () => {
    const { service } = setup(bcrypt.hashSync('test-password', 4));
    const wrong = service.login('admin@example.test', 'nope');
    await expect(wrong).rejects.toBeInstanceOf(UnauthorizedError);
    await expect(wrong).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' });
    await expect(service.login('ghost@x.com', 'test-password')).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
  });

  it('accepts a legacy plaintext password once and upgrades it to bcrypt in place', async () => {
    const { admin, service } = setup('test-password');
    await service.login('admin@example.test', 'test-password');
    const stored = admin.rows[0]!.password;
    expect(isBcryptHash(stored)).toBe(true);
    expect(bcrypt.compareSync('test-password', stored)).toBe(true);
    // still works after the upgrade
    await expect(service.login('admin@example.test', 'test-password')).resolves.toMatchObject({ user: { id: 1 } });
  });

  it('does not upgrade when the legacy plaintext password is wrong', async () => {
    const { admin, service } = setup('test-password');
    await expect(service.login('admin@example.test', 'test-password5')).rejects.toBeInstanceOf(UnauthorizedError);
    expect(admin.rows[0]!.password).toBe('test-password');
  });

  it('still logs in when the hash upgrade fails (e.g. column not widened yet)', async () => {
    const admin = createMemoryAdminRepository([{ id: 1, email: 'a@b.c', password: 'plain' }]);
    admin.updatePassword = async () => { throw new Error("ER_DATA_TOO_LONG: Data too long for column 'password'"); };
    const service = createAuthService({ admin, tokens, logger, bcryptRounds: 4 });
    await expect(service.login('a@b.c', 'plain')).resolves.toMatchObject({ user: { id: 1 } });
  });

  it('me returns the current admin or 401 when it no longer exists', async () => {
    const { service } = setup(bcrypt.hashSync('x', 4));
    await expect(service.me(1)).resolves.toEqual({ id: 1, email: 'admin@example.test', username: 'admin@example.test' });
    await expect(service.me(99)).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it('isBcryptHash recognises $2a/$2b/$2y hashes only', () => {
    expect(isBcryptHash(bcrypt.hashSync('x', 4))).toBe(true);
    expect(isBcryptHash('$2y$10$' + 'a'.repeat(53))).toBe(true);
    expect(isBcryptHash('test-password')).toBe(false);
    expect(isBcryptHash('$2b$10$short')).toBe(false);
  });
});
