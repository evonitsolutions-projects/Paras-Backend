import { describe, expect, it } from 'vitest';
import { checkNewPassword, parseCreateUserArgs } from '../../migrations/scripts/create-user.js';

describe('db:create-user argument parsing', () => {
  it('reads --email and --role (both forms)', () => {
    expect(parseCreateUserArgs(['--email', 'tsa@example.test', '--role', 'trip_assigner'])).toEqual({ email: 'tsa@example.test', role: 'trip_assigner' });
    expect(parseCreateUserArgs(['--role=admin', '--email=Boss@Example.test'])).toEqual({ email: 'Boss@Example.test', role: 'admin' });
  });

  it('requires a valid email and a known role', () => {
    expect(() => parseCreateUserArgs(['--role', 'admin'])).toThrow(/--email/);
    expect(() => parseCreateUserArgs(['--email', 'not-an-email', '--role', 'admin'])).toThrow(/email/i);
    expect(() => parseCreateUserArgs(['--email', 'a@b.co'])).toThrow(/--role/);
    expect(() => parseCreateUserArgs(['--email', 'a@b.co', '--role', 'root'])).toThrow(/admin\|trip_assigner/);
  });

  it('refuses a password on the command line and unknown flags', () => {
    expect(() => parseCreateUserArgs(['--email', 'a@b.co', '--role', 'admin', '--password', 'x'])).toThrow(/NEW_USER_PASSWORD/);
    expect(() => parseCreateUserArgs(['--email', 'a@b.co', '--role', 'admin', '--password=x'])).toThrow(/NEW_USER_PASSWORD/);
    expect(() => parseCreateUserArgs(['--email', 'a@b.co', '--role', 'admin', '--force'])).toThrow(/Unknown argument/);
  });

  it('checks the new password (8..72 chars, bcrypt limit)', () => {
    expect(() => checkNewPassword('')).toThrow(/at least 8/);
    expect(() => checkNewPassword('short')).toThrow(/at least 8/);
    expect(() => checkNewPassword('x'.repeat(73))).toThrow(/72/);
    expect(() => checkNewPassword('long-enough-1')).not.toThrow();
  });
});
