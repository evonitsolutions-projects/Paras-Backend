import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../../src/core/db.js';
import { createMySqlDriverRepository, driverKey } from '../../src/modules/driver/driver.repository.js';
import { createMySqlReturnsRepository } from '../../src/modules/returns/returns.repository.js';
import { createIntegrationDb, RUN_DB_TESTS } from '../helpers/db.js';
import { cleanup, insertVehicle, marker, parcelsRepo, parcelWrite } from './_trips.fixture.js';

// Requires migrations 004 (emp_password), 005 (driver_payment) and 007 (parcel_return).
describe.skipIf(!RUN_DB_TESTS)('driver repository (MySQL)', () => {
  let db: Db;
  const tag = marker();
  const consignor = `DRV-${tag}`;
  const first = `Drv${tag}`;
  const last = 'Tester';
  const username = `drv-${tag}@example.test`;
  let deptId = 0;
  let positionId = 0;
  let empId = 0;
  let loginId = 0;
  let vehicleId = 0;
  const parcelIds: number[] = [];
  const day = '2031-03-10';

  beforeAll(async () => {
    db = createIntegrationDb();
    // A fresh database (CI) has no department or position rows to point at, so make our own.
    deptId = (await db.exec('INSERT INTO department (dept_name) VALUES (?)', [`DRV-${tag}`.slice(0, 40)])).insertId;
    positionId = (await db.exec('INSERT INTO `position` (position_name, per_day_salary) VALUES (?, ?)', [`DRV-${tag}`.slice(0, 40), '1'])).insertId;
    const e = await db.exec(
      `INSERT INTO employee (fname, lname, address, email, dob, contact_number, join_date, monthly_salary, dept_id, position_id, pan, licence, username, password)
       VALUES (?, ?, 'Addr', ?, '1990-01-01', '9000000000', '2030-01-01', '1', ?, ?, '', '', ?, 'x')`,
      [first, last, username, deptId, positionId, username],
    );
    empId = e.insertId;
    const l = await db.exec('INSERT INTO emp_password (emp_id, username, password, role) VALUES (?, ?, ?, ?)', [empId, username, 'x', 'driver']);
    loginId = l.insertId;
    vehicleId = await insertVehicle(db, `DRV${tag}`.slice(0, 20));
    const parcels = parcelsRepo(db);
    // 1: To Pay 500, 2: already paid 300, 3: to pay but on someone else's trip
    for (const w of [
      parcelWrite(consignor, { statusOfAmount: 1, total: 500, amtPaid: 0, amtPending: 500 }),
      parcelWrite(consignor, { statusOfAmount: 2, total: 300, amtPaid: 300, amtPending: 0 }),
      parcelWrite(consignor, { statusOfAmount: 1, total: 100, amtPaid: 0, amtPending: 100 }),
    ]) parcelIds.push(await parcels.insert(w));
    const trip = (parcelId: number, driver: string) => db.exec(
      `INSERT INTO add_tripsheet (fk_vehicle_id, fk_parcel_id, status, assigned_date, driverName, hamali1, hamali2, diesel, toll, hamali_charge, deliverystatus, advance, reason, cDate, url)
       VALUES (?, ?, '1', ?, ?, '', '', '0', '0', '0', 0, '0', '', ?, '')`,
      [vehicleId, parcelId, day, driver, day],
    );
    await trip(parcelIds[0]!, `  ${first.toUpperCase()}   ${last}  `);
    await trip(parcelIds[1]!, `${first} ${last}`);
    await trip(parcelIds[2]!, 'Somebody Else');
  });

  afterAll(async () => {
    await db.exec('DELETE FROM parcel_return WHERE emp_id = ?', [empId]);
    await db.exec('DELETE FROM driver_payment WHERE emp_id = ?', [empId]);
    await cleanup(db, [vehicleId], consignor);
    await db.exec('DELETE FROM emp_password WHERE id = ?', [loginId]);
    await db.exec('DELETE FROM employee WHERE emp_id = ?', [empId]);
    await db.exec('DELETE FROM `position` WHERE position_id = ?', [positionId]);
    await db.exec('DELETE FROM department WHERE dept_id = ?', [deptId]);
    await db.close();
  });

  const key = () => driverKey(first, last);

  it('finds the employee behind a login', async () => {
    const e = await createMySqlDriverRepository(db).findEmployee(loginId);
    expect(e).toMatchObject({ empId, firstName: first, lastName: last, username });
    expect(await createMySqlDriverRepository(db).findEmployee(999999999)).toBeNull();
  });

  it('lists only the parcels on this driver\'s trips (name match ignores case and extra spaces)', async () => {
    const rows = await createMySqlDriverRepository(db).parcels(key(), day, day);
    expect(rows.map((r) => Number(r.parcel_id)).sort()).toEqual([parcelIds[0], parcelIds[1]].sort());
    expect(await createMySqlDriverRepository(db).parcel(key(), parcelIds[2]!)).toBeNull();
    expect(await createMySqlDriverRepository(db).parcels(key(), '2031-03-11', '2031-03-12')).toEqual([]);
  });

  it('records part then full payment, updating the parcel, and refuses overpay / paid / foreign parcels', async () => {
    const repo = createMySqlDriverRepository(db);
    const pay = (parcelId: number, amount: number) => repo.record({ empId, driverKey: key(), parcelId, mode: 'upi', amount, transactionNo: 'T1', screenshot: null });
    const p1 = parcelIds[0]!;
    expect((await pay(p1, 200)).kind).toBe('ok');
    let [row] = await db.query<{ amt_paid: string; amt_pending: string; status_of_amount: string; isPaid: number }>('SELECT amt_paid, amt_pending, status_of_amount, isPaid FROM parcel WHERE parcel_id = ?', [p1]);
    expect(row).toMatchObject({ amt_paid: '200', amt_pending: '300', status_of_amount: '1', isPaid: 0 });
    expect(await pay(p1, 301)).toEqual({ kind: 'overpay', due: 300 });
    expect((await pay(p1, 300)).kind).toBe('ok');
    [row] = await db.query('SELECT amt_paid, amt_pending, status_of_amount, isPaid FROM parcel WHERE parcel_id = ?', [p1]);
    expect(row).toMatchObject({ amt_paid: '500', amt_pending: '0', status_of_amount: '2', isPaid: 1 });
    expect(await pay(p1, 1)).toEqual({ kind: 'overpay', due: 0 });
    expect(await pay(parcelIds[1]!, 1)).toEqual({ kind: 'overpay', due: 0 });
    expect(await pay(parcelIds[2]!, 1)).toEqual({ kind: 'not_found' });
    expect(await repo.payments(p1)).toHaveLength(2);
    const today = new Date().toISOString().slice(0, 10);
    const totals = await repo.totalsOn(empId, today);
    expect(totals.upi).toBe(500);
    expect(totals.count).toBe(2);
  });

  it('shows the collected amount on the parcel row', async () => {
    const rows = await createMySqlDriverRepository(db).parcels(key(), day, day);
    expect(Number(rows.find((r) => Number(r.parcel_id) === parcelIds[0])!.collected)).toBe(500);
  });

  it('returns a parcel: logs it, takes it off the trip, makes it assignable again and keeps the payments', async () => {
    const repo = createMySqlDriverRepository(db);
    const p1 = parcelIds[0]!;
    await db.exec("UPDATE parcel SET parcel_status = '2' WHERE parcel_id = ?", [p1]);
    const base = { empId, driverKey: key(), driverName: `${first} ${last}` };
    expect(await repo.returnParcel({ ...base, parcelId: parcelIds[2]!, reason: 'damaged', note: null })).toEqual({ kind: 'not_found' });
    const res = await repo.returnParcel({ ...base, parcelId: p1, reason: 'consignee_refused', note: 'Shop shut' });
    expect(res.kind).toBe('ok');
    const [parcel] = await db.query<{ parcel_status: string }>('SELECT parcel_status FROM parcel WHERE parcel_id = ?', [p1]);
    expect(parcel?.parcel_status).toBe('1');
    expect(await db.query('SELECT 1 FROM add_tripsheet WHERE fk_parcel_id = ?', [p1])).toHaveLength(0);
    expect(await repo.parcel(key(), p1)).toBeNull();
    expect(await repo.payments(p1)).toHaveLength(2);
    expect(await repo.returnParcel({ ...base, parcelId: p1, reason: 'damaged', note: null })).toEqual({ kind: 'not_found' });

    const list = await createMySqlReturnsRepository(db).list({ driverId: empId, page: 1, limit: 10 });
    expect(list.total).toBe(1);
    expect(list.rows[0]).toMatchObject({ parcelId: p1, reason: 'consignee_refused', note: 'Shop shut', driverName: `${first} ${last}`, collected: 500, consignorName: consignor, unassigned: true });
    expect(await createMySqlReturnsRepository(db).list({ driverId: empId, reason: 'damaged', page: 1, limit: 10 })).toMatchObject({ total: 0 });
    expect(await createMySqlReturnsRepository(db).list({ parcelIds: [], page: 1, limit: 10 })).toEqual({ rows: [], total: 0 });
    expect(await createMySqlReturnsRepository(db).drivers()).toContainEqual({ id: empId, name: `${first} ${last}` });
  });
});
