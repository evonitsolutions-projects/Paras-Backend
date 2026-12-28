import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../../src/core/db.js';
import { createMySqlTripsheetsRepository } from '../../src/modules/tripsheets/tripsheets.repository.js';
import { createIntegrationDb, RUN_DB_TESTS } from '../helpers/db.js';
import { marker } from './_trips.fixture.js';

// Requires migration 004 (emp_password).
describe.skipIf(!RUN_DB_TESTS)('tripsheet driver picker (MySQL)', () => {
  let db: Db;
  const tag = marker();
  let deptId = 0;
  let driverPositionId = 0;
  let otherPositionId = 0;
  const empIds: number[] = [];

  async function employee(first: string, positionId: number): Promise<number> {
    const r = await db.exec(
      `INSERT INTO employee (fname, lname, address, email, dob, contact_number, join_date, monthly_salary, dept_id, position_id, pan, licence, username, password)
       VALUES (?, 'Pick', 'Addr', '', '1990-01-01', '', '2030-01-01', '1', ?, ?, '', '', '', '')`,
      [first, deptId, positionId],
    );
    empIds.push(r.insertId);
    return r.insertId;
  }

  beforeAll(async () => {
    db = createIntegrationDb();
    deptId = (await db.exec('INSERT INTO department (dept_name) VALUES (?)', [`PCK-${tag}`.slice(0, 40)])).insertId;
    driverPositionId = (await db.exec("INSERT INTO `position` (position_name, per_day_salary) VALUES ('Driver ', '1')")).insertId;
    otherPositionId = (await db.exec('INSERT INTO `position` (position_name, per_day_salary) VALUES (?, ?)', [`PCK-${tag}`.slice(0, 40), '1'])).insertId;
  });

  afterAll(async () => {
    for (const id of empIds) {
      await db.exec('DELETE FROM emp_password WHERE emp_id = ?', [id]);
      await db.exec('DELETE FROM employee WHERE emp_id = ?', [id]);
    }
    await db.exec('DELETE FROM `position` WHERE position_id IN (?, ?)', [driverPositionId, otherPositionId]);
    await db.exec('DELETE FROM department WHERE dept_id = ?', [deptId]);
    await db.close();
  });

  it('lists every employee whose position is Driver, with or without a login, once each', async () => {
    const noLogin = await employee(`A${tag}`, driverPositionId);
    const bothWays = await employee(`B${tag}`, driverPositionId);
    const loginOnly = await employee(`C${tag}`, otherPositionId);
    const neither = await employee(`D${tag}`, otherPositionId);
    for (const id of [bothWays, loginOnly]) {
      await db.exec('INSERT INTO emp_password (emp_id, username, password, role) VALUES (?, ?, ?, ?)', [id, `pck-${id}-${tag}`, 'x', 'driver']);
    }
    const ids = (await createMySqlTripsheetsRepository(db).drivers(tag)).map((d) => d.id);
    expect(ids).toEqual([noLogin, bothWays, loginOnly]);
    expect(ids).not.toContain(neither);
  });

  it('employees(search, position) keeps only the employees whose position (or department) starts with it', async () => {
    const inPos = await employee(`E${tag}`, otherPositionId);
    const inDeptOnly = await employee(`F${tag}`, driverPositionId);
    const repo = createMySqlTripsheetsRepository(db);
    // otherPositionId is named PCK-<tag> and the department PCK-<tag> too, so both employees match by department,
    // but only the first one by position name; the driver-position one still matches through the department.
    const byPrefix = (await repo.employees(tag, `pck-${tag}`.toLowerCase())).map((e) => e.id);
    expect(byPrefix).toContain(inPos);
    expect(byPrefix).toContain(inDeptOnly);
    expect((await repo.employees(tag, 'driver')).map((e) => e.id)).toContain(inDeptOnly);
    expect((await repo.employees(tag, 'driver')).map((e) => e.id)).not.toContain(inPos);
    expect(await repo.employees(tag, 'no-such-position')).toEqual([]);
  });
});
