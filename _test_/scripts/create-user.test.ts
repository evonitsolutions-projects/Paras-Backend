import { describe, expect, it } from 'vitest';
import { checkNewPassword, parseCreateUserArgs } from '../../migrations/scripts/create-user.js';

describe('db:create-user argument parsing', () => {
  it('reads --username (or --email), --role and --emp-id', () => {
    expect(parseCreateUserArgs(['--email=Boss@Example.test', '--role=admin'])).toEqual({ username: 'Boss@Example.test', role: 'admin' });
    expect(parseCreateUserArgs(['--username', 'ravi', '--role', 'driver', '--emp-id', '7'])).toEqual({ username: 'ravi', role: 'driver', empId: 7 });
  });

  it('requires a username, a known role, and an employee only for non-admins', () => {
    expect(() => parseCreateUserArgs(['--role', 'admin'])).toThrow(/--username/);
    expect(() => parseCreateUserArgs(['--username', 'has space', '--role', 'admin'])).toThrow(/username/i);
    expect(() => parseCreateUserArgs(['--username', 'abc'])).toThrow(/--role/);
    expect(() => parseCreateUserArgs(['--username', 'abc', '--role', 'root'])).toThrow(/admin\|trip_assigner\|driver/);
    expect(() => parseCreateUserArgs(['--username', 'abc', '--role', 'trip_assigner'])).toThrow(/--emp-id/);
    expect(() => parseCreateUserArgs(['--username', 'abc', '--role', 'admin', '--emp-id', '1'])).toThrow(/not an employee/);
  });

  it('refuses a password on the command line and unknown flags', () => {
    expect(() => parseCreateUserArgs(['--username', 'abc', '--role', 'admin', '--password', 'x'])).toThrow(/NEW_USER_PASSWORD/);
    expect(() => parseCreateUserArgs(['--username', 'abc', '--role', 'admin', '--password=x'])).toThrow(/NEW_USER_PASSWORD/);
    expect(() => parseCreateUserArgs(['--username', 'abc', '--role', 'admin', '--force'])).toThrow(/Unknown argument/);
  });

  it('checks the new password (8..72 chars, bcrypt limit)', () => {
    expect(() => checkNewPassword('')).toThrow(/at least 8/);
    expect(() => checkNewPassword('short')).toThrow(/at least 8/);
    expect(() => checkNewPassword('x'.repeat(73))).toThrow(/72/);
    expect(() => checkNewPassword('long-enough-1')).not.toThrow();
  });
});
