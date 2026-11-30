import mysql from 'mysql2/promise';
import type { Env } from '../config/env.js';

/** Values allowed as `?` placeholders. Arrays expand for `IN (?)`. */
export type SqlValue = string | number | boolean | null | Date | Buffer;
export type SqlParams = ReadonlyArray<SqlValue | ReadonlyArray<SqlValue>>;

export interface ExecResult {
  insertId: number;
  affectedRows: number;
}

/** Something SQL can run against: the pool, or a transaction connection. */
export interface Queryable {
  /** SELECT: returns rows. Always use `?` placeholders, never string concatenation. */
  query<T = Record<string, unknown>>(sql: string, params?: SqlParams): Promise<T[]>;
  /** INSERT/UPDATE/DELETE: returns insertId + affectedRows. */
  exec(sql: string, params?: SqlParams): Promise<ExecResult>;
}

export interface Db extends Queryable {
  /** Runs fn inside BEGIN/COMMIT on one connection; ROLLBACK + rethrow on error. */
  tx<T>(fn: (q: Queryable) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

type QueryFn = (sql: string, params?: unknown) => Promise<[unknown, unknown]>;

interface ConnectionLike {
  query: QueryFn;
  beginTransaction(): Promise<void>;
  commit(): Promise<void>;
  rollback(): Promise<void>;
  release(): void;
}

/** The subset of mysql2's Pool we use (lets unit tests supply a recording fake). */
export interface PoolLike {
  query: QueryFn;
  getConnection(): Promise<ConnectionLike>;
  end(): Promise<void>;
}

function wrap(run: QueryFn): Queryable {
  return {
    async query<T>(sql: string, params: SqlParams = []) {
      const [rows] = await run(sql, params);
      return rows as T[];
    },
    async exec(sql, params = []) {
      const [res] = await run(sql, params);
      const r = res as { insertId?: number; affectedRows?: number };
      return { insertId: Number(r.insertId ?? 0), affectedRows: Number(r.affectedRows ?? 0) };
    },
  };
}

export function createDb(pool: PoolLike): Db {
  const base = wrap((sql, params) => pool.query(sql, params));
  return {
    ...base,
    async tx(fn) {
      const conn = await pool.getConnection();
      try {
        await conn.beginTransaction();
        const result = await fn(wrap((sql, params) => conn.query(sql, params)));
        await conn.commit();
        return result;
      } catch (err) {
        await conn.rollback();
        throw err;
      } finally {
        conn.release();
      }
    },
    close: () => pool.end(),
  };
}

export function createPool(env: Env): mysql.Pool {
  return mysql.createPool({
    host: env.DB_HOST,
    port: env.DB_PORT,
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    database: env.DB_NAME,
    connectionLimit: env.DB_CONNECTION_LIMIT,
    // DATE/DATETIME come back as 'YYYY-MM-DD' strings (the frontend works with strings; avoids TZ shifts).
    dateStrings: true,
    charset: 'utf8mb4',
    multipleStatements: false,
  });
}

/** Convenience for server.ts / scripts: env -> pool -> Db. */
export function createMySqlDb(env: Env): Db {
  return createDb(createPool(env) as unknown as PoolLike);
}
