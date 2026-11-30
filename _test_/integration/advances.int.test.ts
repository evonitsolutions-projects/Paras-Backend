import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db, Queryable } from '../../src/core/db.js';
import { createIntegrationDb, inRolledBackTx, RUN_DB_TESTS } from '../helpers/db.js';

/** Db view over a transaction: nested tx() just reuses it, so everything rolls back at the end. */
const asDb = (q: Queryable): Db => ({ ...q, tx: (fn) => fn(q), close: async () => undefined });

import { createMySqlAdvancesRepository } from '../../src/modules/advances/advances.repository.js';

describe.skipIf(!RUN_DB_TESTS)('advances repository (MySQL)', () => {
  let db: Db;
  beforeAll(() => { db = createIntegrationDb(); });
  afterAll(async () => { await db.close(); });

  it('creates, lists by status and marks all of an employee\'s advances returned', async () => {
    await inRolledBackTx(db, async (q) => {
      const dept = (await q.exec("INSERT INTO department (dept_name) VALUES ('INT')")).insertId;
      const pos = (await q.exec("INSERT INTO `position` (position_name, per_day_salary) VALUES ('INT', '1')")).insertId;
      const emp = (await q.exec(
        "INSERT INTO employee (fname, lname, address, email, dob, contact_number, join_date, monthly_salary, dept_id, position_id, pan, licence, username, password) VALUES ('Int','Adv','a','','1990-01-01','','2025-01-01','1',?,?,'','','','')",
        [dept, pos],
      )).insertId;
      const repo = createMySqlAdvancesRepository(asDb(q));
      expect(await repo.employeeExists(emp)).toBe(true);
      const a = await repo.create({ employeeId: emp, amount: 250.5, purpose: 'p', date: '2025-02-02' });
      await repo.create({ employeeId: emp, amount: 100, purpose: 'q', date: '2025-02-03' });
      expect(await repo.get(a)).toMatchObject({ amount: 250.5, status: 0, employeeName: 'Int Adv' });
      expect(await repo.markReturned(emp)).toBe(2);
      expect((await repo.list(1)).filter((x) => x.employeeId === emp)).toHaveLength(2);
      expect(await repo.markReturned(emp)).toBe(0);
    });
  });
});
