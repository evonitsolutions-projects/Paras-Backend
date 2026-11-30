import { describe, expect, it } from 'vitest';
import { createDb, type PoolLike } from '../../src/core/db.js';

/** Hand-written fake of the mysql2 pool surface createDb relies on (records calls, no SQL engine). */
function fakePool(opts: { failOn?: string } = {}) {
  const log: string[] = [];
  const conn = {
    query: async (sql: string, params?: unknown) => {
      log.push(`conn:${sql}:${JSON.stringify(params ?? [])}`);
      if (opts.failOn && sql.includes(opts.failOn)) throw new Error('boom');
      return [sql.startsWith('SELECT') ? [{ n: 1 }] : { insertId: 9, affectedRows: 1 }, []];
    },
    beginTransaction: async () => { log.push('begin'); },
    commit: async () => { log.push('commit'); },
    rollback: async () => { log.push('rollback'); },
    release: () => { log.push('release'); },
  };
  const pool = {
    query: async (sql: string, params?: unknown) => {
      log.push(`pool:${sql}:${JSON.stringify(params ?? [])}`);
      return [sql.startsWith('SELECT') ? [{ n: 1 }] : { insertId: 5, affectedRows: 2 }, []];
    },
    getConnection: async () => conn,
    end: async () => { log.push('end'); },
  };
  return { pool: pool as unknown as PoolLike, log };
}

describe('createDb', () => {
  it('query returns rows and exec returns insertId/affectedRows', async () => {
    const { pool, log } = fakePool();
    const db = createDb(pool);
    expect(await db.query('SELECT 1 AS n WHERE ? = ?', [1, 1])).toEqual([{ n: 1 }]);
    expect(await db.exec('UPDATE t SET a = ?', ['x'])).toEqual({ insertId: 5, affectedRows: 2 });
    expect(log).toEqual(['pool:SELECT 1 AS n WHERE ? = ?:[1,1]', 'pool:UPDATE t SET a = ?:["x"]']);
  });

  it('tx commits and releases on success', async () => {
    const { pool, log } = fakePool();
    const db = createDb(pool);
    const result = await db.tx(async (q) => {
      await q.exec('INSERT INTO t VALUES (?)', [1]);
      return (await q.query('SELECT 1')).length;
    });
    expect(result).toBe(1);
    expect(log).toEqual(['begin', 'conn:INSERT INTO t VALUES (?):[1]', 'conn:SELECT 1:[]', 'commit', 'release']);
  });

  it('tx rolls back, releases and rethrows on failure', async () => {
    const { pool, log } = fakePool({ failOn: 'DELETE' });
    const db = createDb(pool);
    await expect(db.tx(async (q) => {
      await q.exec('UPDATE t SET a = 1');
      await q.exec('DELETE FROM t');
    })).rejects.toThrow('boom');
    expect(log).toEqual(['begin', 'conn:UPDATE t SET a = 1:[]', 'conn:DELETE FROM t:[]', 'rollback', 'release']);
  });

  it('close ends the pool', async () => {
    const { pool, log } = fakePool();
    await createDb(pool).close();
    expect(log).toEqual(['end']);
  });
});
