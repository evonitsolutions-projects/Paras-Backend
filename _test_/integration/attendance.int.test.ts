import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db, Queryable } from '../../src/core/db.js';
import { createIntegrationDb, inRolledBackTx, RUN_DB_TESTS } from '../helpers/db.js';

/** Db view over a transaction: nested tx() just reuses it, so everything rolls back at the end. */
const asDb = (q: Queryable): Db => ({ ...q, tx: (fn) => fn(q), close: async () => undefined });

import { createMySqlAttendanceRepository } from '../../src/modules/attendance/attendance.repository.js';

describe.skipIf(!RUN_DB_TESTS)('attendance repository (MySQL)', () => {
  let db: Db;
  beforeAll(() => { db = createIntegrationDb(); });
  afterAll(async () => { await db.close(); });

  it('inserts per date and summarises present/absent in range', async () => {
    await inRolledBackTx(db, async (q) => {
      const dept = (await q.exec("INSERT INTO department (dept_name) VALUES ('INT')")).insertId;
      const pos = (await q.exec("INSERT INTO `position` (position_name, per_day_salary) VALUES ('INT', '1')")).insertId;
      const emp = (await q.exec(
        "INSERT INTO employee (fname, lname, address, email, dob, contact_number, join_date, monthly_salary, dept_id, position_id, pan, licence, username, password) VALUES ('Int','Att','a','','1990-01-01','','2025-01-01','1',?,?,'','','','')",
        [dept, pos],
      )).insertId;
      const repo = createMySqlAttendanceRepository(asDb(q));
      expect(await repo.existingEmployeeIds([emp, 0])).toEqual([emp]);
      await repo.insertForDate('2031-03-01', [{ employeeId: emp, status: 1 }]);
      await repo.insertForDate('2031-03-02', [{ employeeId: emp, status: 0 }]);
      expect(await repo.countForDate('2031-03-01')).toBe(1);
      const row = (await repo.summary('2031-03-01', '2031-03-01')).find((r) => r.employeeId === emp);
      expect(row).toMatchObject({ present: 1, absent: 0, name: 'Int Att' });
      expect((await repo.forEmployee(emp, '2031-03-01', '2031-03-02')).map((r) => r.status)).toEqual([1, 0]);
      expect(await repo.employeeName(emp)).toBe('Int Att');
      expect((await repo.list('2031-03-02', '2031-03-02')).length).toBe(1);
    });
  });
});
