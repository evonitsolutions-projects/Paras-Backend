import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db, Queryable } from '../../src/core/db.js';
import { createIntegrationDb, inRolledBackTx, RUN_DB_TESTS } from '../helpers/db.js';

/** Db view over a transaction: nested tx() just reuses it, so everything rolls back at the end. */
const asDb = (q: Queryable): Db => ({ ...q, tx: (fn) => fn(q), close: async () => undefined });

import { createMySqlSalaryRepository } from '../../src/modules/salary/salary.repository.js';

describe.skipIf(!RUN_DB_TESTS)('salary repository (MySQL)', () => {
  let db: Db;
  beforeAll(() => { db = createIntegrationDb(); });
  afterAll(async () => { await db.close(); });

  it('reads formula facts and inserts a Paid row', async () => {
    await inRolledBackTx(db, async (q) => {
      const dept = (await q.exec("INSERT INTO department (dept_name) VALUES ('INT')")).insertId;
      const pos = (await q.exec("INSERT INTO `position` (position_name, per_day_salary) VALUES ('INT', '700')")).insertId;
      const emp = (await q.exec(
        "INSERT INTO employee (fname, lname, address, email, dob, contact_number, join_date, monthly_salary, dept_id, position_id, pan, licence, username, password) VALUES ('Int','Sal','a','','1990-01-01','','2025-01-01','1',?,?,'','','','')",
        [dept, pos],
      )).insertId;
      await q.exec("INSERT INTO add_attendance (emp_id, date, status) VALUES (?, '2031-04-01', '1'), (?, '2031-04-02', '1'), (?, '2031-04-03', '0')", [emp, emp, emp]);
      await q.exec("INSERT INTO advance_salry (fk_emp_id, amount, purpose, date, status) VALUES (?, '500', 'x', '2031-04-02', '0'), (?, '999', 'y', '2031-04-02', '1')", [emp, emp]);
      const repo = createMySqlSalaryRepository(asDb(q));
      expect(await repo.getFacts(0, '2031-04-01', '2031-04-30')).toBeNull();
      const facts = await repo.getFacts(emp, '2031-04-01', '2031-04-30');
      expect(facts).toMatchObject({ perDay: 700, present: 2, absent: 1, attendanceRows: 3, advance: 500, paid: false, department: 'INT' });
      await repo.tx(async (core) => {
        const id = await core.insert({ employeeId: emp, from: '2031-04-01', to: '2031-04-30', total: 200, givenDate: '2031-04-30' });
        expect(await core.get(id)).toMatchObject({ total: 200, status: 'Paid', employeeName: 'Int Sal' });
      });
      expect((await repo.getFacts(emp, '2031-04-01', '2031-04-30'))!.paid).toBe(true);
      expect((await repo.list('2031-04-30', '2031-04-30')).length).toBe(1);
    });
  });
});
