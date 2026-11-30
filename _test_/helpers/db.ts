import dotenv from 'dotenv';
import { loadEnv, type Env } from '../../src/config/env.js';
import { createMySqlDb, type Db } from '../../src/core/db.js';

/**
 * Gate for repository integration tests (_test_/integration/*.int.test.ts):
 *   describe.skipIf(!RUN_DB_TESTS)('members repository (MySQL)', () => { ... })
 * Run with `npm run test:int` (sets RUN_DB_TESTS=1) against the DB configured in backend/.env.
 * Tests must clean up after themselves (unique marker values + afterAll DELETE, or db.tx + rollback).
 */
export const RUN_DB_TESTS = process.env.RUN_DB_TESTS === '1';

export function integrationEnv(): Env {
  dotenv.config({ quiet: true });
  return loadEnv();
}

export function createIntegrationDb(): Db {
  return createMySqlDb(integrationEnv());
}

/** Runs fn in a transaction that is always rolled back (leaves the DB untouched). */
export async function inRolledBackTx(db: Db, fn: (q: Parameters<Parameters<Db['tx']>[0]>[0]) => Promise<void>): Promise<void> {
  const ROLLBACK = Symbol('rollback');
  try {
    await db.tx(async (q) => {
      await fn(q);
      throw ROLLBACK;
    });
  } catch (err) {
    if (err !== ROLLBACK) throw err;
  }
}
