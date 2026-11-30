import { describe, expect, it } from 'vitest';
import { loadEnv } from '../../src/config/env.js';

const base = {
  JWT_SECRET: 'a'.repeat(48),
  DB_NAME: 'parasroadslines_db',
  DB_USER: 'root',
};

describe('loadEnv', () => {
  it('applies defaults and coerces types', () => {
    const env = loadEnv(base);
    expect(env.PORT).toBe(4000);
    expect(env.DB_PORT).toBe(3306);
    expect(env.DB_PASSWORD).toBe('');
    expect(env.COOKIE_SECURE).toBe(false);
    expect(env.MAX_UPLOAD_MB).toBe(5);
    expect(env.JWT_EXPIRES_IN).toBe('8h');
    expect(env.CORS_ORIGIN).toEqual(['http://localhost:5173']);
    expect(env.SMS_ENABLED).toBe(false);
    expect(env.BCRYPT_ROUNDS).toBe(10);
  });

  it('parses booleans and comma separated origins', () => {
    const env = loadEnv({ ...base, COOKIE_SECURE: 'true', CORS_ORIGIN: 'http://a.test, http://b.test', PORT: '5000' });
    expect(env.COOKIE_SECURE).toBe(true);
    expect(env.CORS_ORIGIN).toEqual(['http://a.test', 'http://b.test']);
    expect(env.PORT).toBe(5000);
  });

  it('rejects a short JWT secret with a readable message', () => {
    expect(() => loadEnv({ ...base, JWT_SECRET: 'short' })).toThrow(/JWT_SECRET/);
  });

  it('rejects a malformed JWT_EXPIRES_IN', () => {
    expect(() => loadEnv({ ...base, JWT_EXPIRES_IN: 'forever' })).toThrow(/JWT_EXPIRES_IN/);
  });

  it('rejects a missing DB_NAME', () => {
    expect(() => loadEnv({ JWT_SECRET: 'a'.repeat(48) })).toThrow(/DB_NAME/);
  });
});
