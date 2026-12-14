import bcrypt from 'bcryptjs';
import { describe, expect, it } from 'vitest';
import { ForbiddenError, UnauthorizedError } from '../../../src/core/errors.js';
import { createAuthService, isBcryptHash } from '../../../src/modules/auth/auth.service.js';
import { createTokenService } from '../../../src/core/auth.js';
import { pino } from 'pino';
import { createMemoryAdminRepository } from './auth.memory.js';

const tokens = createTokenService({ secret: 'k'.repeat(48), expiresIn: '1h' });
const logger = pino({ level: 'silent' });

function setup(password: string, role?: string) {
  const admin = createMemoryAdminRepository([{ id: 1, username: 'admin@example.test', password, ...(role ? { role } : {}) }]);
  const service = createAuthService({ admin, tokens, logger, bcryptRounds: 4 });
  return { admin, service };
}

describe('auth service', () => {
  it('logs in with a bcrypt-hashed password and returns a public user + token', async () => {
    const { service } = setup(bcrypt.hashSync('test-password', 4));
    const result = await service.login('admin@example.test', 'test-password');
    expect(result.user).toEqual({ id: 1, email: 'admin@example.test', username: 'admin@example.test', role: 'admin' });
    expect(tokens.verify(result.token)).toEqual({ id: 1, email: 'admin@example.test', role: 'admin' });
    expect(JSON.stringify(result)).not.toContain('password');
  });

  it('rejects a wrong password and an unknown email with the same 401', async () => {
    const { service } = setup(bcrypt.hashSync('test-password', 4));
    const wrong = service.login('admin@example.test', 'nope');
    await expect(wrong).rejects.toBeInstanceOf(UnauthorizedError);
    await expect(wrong).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS', message: 'Invalid username or password' });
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
    const admin = createMemoryAdminRepository([{ id: 1, username: 'a@b.c', password: 'plain' }]);
    admin.updatePassword = async () => { throw new Error("ER_DATA_TOO_LONG: Data too long for column 'password'"); };
    const service = createAuthService({ admin, tokens, logger, bcryptRounds: 4 });
    await expect(service.login('a@b.c', 'plain')).resolves.toMatchObject({ user: { id: 1 } });
  });

  it('me returns the current admin or 401 when it no longer exists', async () => {
    const { service } = setup(bcrypt.hashSync('x', 4));
    await expect(service.me(1)).resolves.toEqual({ id: 1, email: 'admin@example.test', username: 'admin@example.test', role: 'admin' });
    await expect(service.me(99)).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it('isBcryptHash recognises $2a/$2b/$2y hashes only', () => {
    expect(isBcryptHash(bcrypt.hashSync('x', 4))).toBe(true);
    expect(isBcryptHash('$2y$10$' + 'a'.repeat(53))).toBe(true);
    expect(isBcryptHash('test-password')).toBe(false);
    expect(isBcryptHash('$2b$10$short')).toBe(false);
  });

  it('carries the trip_assigner role in the user and the token', async () => {
    const { service } = setup(bcrypt.hashSync('pw', 4), 'trip_assigner');
    const r = await service.login('admin@example.test', 'pw');
    expect(r.user.role).toBe('trip_assigner');
    expect(tokens.verify(r.token).role).toBe('trip_assigner');
    await expect(service.me(1)).resolves.toMatchObject({ role: 'trip_assigner' });
  });

  describe('mobile client login', () => {
    it('allows a trip_assigner', async () => {
      const { service } = setup(bcrypt.hashSync('pw', 4), 'trip_assigner');
      await expect(service.login('admin@example.test', 'pw', { mobile: true })).resolves.toMatchObject({ user: { role: 'trip_assigner' } });
    });

    it('refuses an admin with 403 ROLE_NOT_ALLOWED (after the password check)', async () => {
      const { service } = setup(bcrypt.hashSync('pw', 4));
      const p = service.login('admin@example.test', 'pw', { mobile: true });
      await expect(p).rejects.toBeInstanceOf(ForbiddenError);
      await expect(p).rejects.toMatchObject({ status: 403, code: 'ROLE_NOT_ALLOWED', message: 'This app is only for trip sheet assigners.' });
    });

    it('wrong credentials stay 401 INVALID_CREDENTIALS even for a non-assigner', async () => {
      const { service } = setup(bcrypt.hashSync('pw', 4));
      await expect(service.login('admin@example.test', 'bad', { mobile: true })).rejects.toMatchObject({ status: 401, code: 'INVALID_CREDENTIALS' });
      await expect(service.login('ghost@example.test', 'pw', { mobile: true })).rejects.toMatchObject({ status: 401, code: 'INVALID_CREDENTIALS' });
    });
  });

  it('refuses a stored role it does not know (403, no token)', async () => {
    const { service } = setup(bcrypt.hashSync('pw', 4), 'superuser');
    await expect(service.login('admin@example.test', 'pw')).rejects.toMatchObject({ status: 403, code: 'FORBIDDEN' });
    await expect(service.me(1)).rejects.toMatchObject({ status: 403 });
  });

  describe('changePassword', () => {
    it('stores a bcrypt hash of the new password when the current one is right', async () => {
      const { admin, service } = setup(bcrypt.hashSync('old-password', 4));
      await service.changePassword(1, 'old-password', 'brand-new-pass');
      expect(bcrypt.compareSync('brand-new-pass', admin.rows[0]!.password)).toBe(true);
      await expect(service.login('admin@example.test', 'old-password')).rejects.toBeInstanceOf(UnauthorizedError);
      await expect(service.login('admin@example.test', 'brand-new-pass')).resolves.toMatchObject({ user: { id: 1 } });
    });

    it('rejects a wrong current password with 400 INVALID_CURRENT_PASSWORD and changes nothing', async () => {
      const hash = bcrypt.hashSync('old-password', 4);
      const { admin, service } = setup(hash);
      await expect(service.changePassword(1, 'nope', 'brand-new-pass')).rejects.toMatchObject({
        status: 400, code: 'INVALID_CURRENT_PASSWORD', message: 'Current password is incorrect',
      });
      expect(admin.rows[0]!.password).toBe(hash);
    });

    it('verifies a legacy plaintext current password and then stores a hash', async () => {
      const { admin, service } = setup('plain-old');
      await expect(service.changePassword(1, 'wrong', 'brand-new-pass')).rejects.toMatchObject({ code: 'INVALID_CURRENT_PASSWORD' });
      expect(admin.rows[0]!.password).toBe('plain-old');
      await service.changePassword(1, 'plain-old', 'brand-new-pass');
      expect(isBcryptHash(admin.rows[0]!.password)).toBe(true);
    });

    it('401 when the session user no longer exists', async () => {
      const { service } = setup(bcrypt.hashSync('x', 4));
      await expect(service.changePassword(99, 'x', 'brand-new-pass')).rejects.toBeInstanceOf(UnauthorizedError);
    });
  });
});
