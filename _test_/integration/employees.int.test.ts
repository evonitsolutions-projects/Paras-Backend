import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db, Queryable } from '../../src/core/db.js';
import { createIntegrationDb, inRolledBackTx, RUN_DB_TESTS } from '../helpers/db.js';

/** Db view over a transaction: nested tx() just reuses it, so everything rolls back at the end. */
const asDb = (q: Queryable): Db => ({ ...q, tx: (fn) => fn(q), close: async () => undefined });

import { createMySqlEmployeesRepository } from '../../src/modules/employees/employees.repository.js';

describe.skipIf(!RUN_DB_TESTS)('employees repository (MySQL)', () => {
  let db: Db;
  beforeAll(() => { db = createIntegrationDb(); });
  afterAll(async () => { await db.close(); });

  it('creates without exposing password, cascades delete', async () => {
    await inRolledBackTx(db, async (q) => {
      const dept = (await q.exec("INSERT INTO department (dept_name) VALUES ('INT-DEPT')")).insertId;
      const pos = (await q.exec("INSERT INTO `position` (position_name, per_day_salary) VALUES ('INT-POS', '500')")).insertId;
      const repo = createMySqlEmployeesRepository(asDb(q));
      expect(await repo.departmentName(dept)).toBe('INT-DEPT');
      expect(await repo.positionName(pos + 100000)).toBeNull();
      const id = await repo.create(
        { fname: 'Int', lname: 'Test', address: 'A', email: '', dob: '1990-01-01', contactNumber: '', joinDate: '2025-01-01', monthlySalary: 12000.5, departmentId: dept, positionId: pos },
        { pan: 'p.pdf', licence: '' },
      );
      const e = await repo.get(id);
      expect(e).toMatchObject({ fname: 'Int', monthlySalary: 12000.5, departmentName: 'INT-DEPT', positionName: 'INT-POS', pan: 'p.pdf' });
      expect(Object.keys(e!)).not.toContain('password');
      await q.exec("INSERT INTO add_attendance (emp_id, date, status) VALUES (?, '2025-01-02', '1')", [id]);
      await q.exec("INSERT INTO advance_salry (fk_emp_id, amount, purpose, date, status) VALUES (?, '10', 'x', '2025-01-02', '0')", [id]);
      expect((await repo.list({ from: '2025-01-01', to: '2025-01-01' })).some((x) => x.id === id)).toBe(true);
      const login = `int-emp-${id}`;
      await repo.update(id, { ...e!, departmentId: dept, positionId: pos }, { pan: 'p.pdf', licence: '' }, { username: login, role: 'driver', passwordHash: 'h' });
      expect((await repo.get(id))!.login).toEqual({ username: login, role: 'driver' });
      expect(await repo.usernameTaken(login)).toBe(true);
      expect(await repo.usernameTaken(login, id)).toBe(false);
      // the compatibility view used by the PHP login shows admins only
      expect(await q.query('SELECT 1 FROM admin WHERE email = ?', [login])).toHaveLength(0);
      expect(await repo.remove(id)).toBe(true);
      expect(await q.query('SELECT 1 FROM emp_password WHERE emp_id = ?', [id])).toHaveLength(0);
      expect(await q.query('SELECT 1 FROM add_attendance WHERE emp_id = ?', [id])).toHaveLength(0);
      expect(await q.query('SELECT 1 FROM advance_salry WHERE fk_emp_id = ?', [id])).toHaveLength(0);
    });
  });
});
