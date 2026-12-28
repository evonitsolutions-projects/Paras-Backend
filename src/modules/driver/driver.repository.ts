import type { Db } from '../../core/db.js';
import { toNumber } from '../../core/convert.js';
import { parcelColumns } from '../parcels/parcels.mapper.js';
import type { DriverEmployee, DriverParcelRow, DriverPaymentRecord, PaymentInput, PaymentMode, RecordResult, ReturnInput, ReturnReason, ReturnResult } from './driver.types.js';

export interface DriverRepository {
  /** The employee linked to a login (`emp_password.id`); null for a login with no employee. */
  findEmployee(loginId: number): Promise<DriverEmployee | null>;
  /** Parcels on trips of this driver (name match) with assigned_date in the inclusive range. */
  parcels(driverKey: string, from: string, to: string): Promise<DriverParcelRow[]>;
  /** One parcel, only if it is on a trip of this driver (any date). */
  parcel(driverKey: string, parcelId: number): Promise<DriverParcelRow | null>;
  payments(parcelId: number): Promise<DriverPaymentRecord[]>;
  /** What this employee collected on one calendar day. */
  totalsOn(empId: number, date: string): Promise<{ cash: number; upi: number; count: number }>;
  /** Re-checks ownership and the amount due under a row lock, stores the payment and updates the parcel. */
  record(input: PaymentInput): Promise<RecordResult>;
  findPayment(id: number): Promise<DriverPaymentRecord | null>;
  /**
   * The driver brings a parcel back: in one transaction (parcel locked, ownership re-checked) logs it in `parcel_return`,
   * removes it from the trip (add_tripsheet row) and sets parcel_status 1 so it can be assigned again. Payments already
   * collected stay on record.
   */
  returnParcel(input: ReturnInput): Promise<ReturnResult>;
}

/** Lower-case, single-spaced name: how a trip's typed driver name is compared with `employee.fname + lname`. */
export const driverKey = (firstName: string, lastName: string): string => `${firstName} ${lastName}`.trim().replace(/\s+/g, ' ').toLowerCase();

const TRIP_DRIVER = "REPLACE(REPLACE(LOWER(TRIM(at.driverName)), '   ', ' '), '  ', ' ')";

const SELECT_PARCEL =
  `SELECT at.assigned_date, at.hamali1, at.hamali2, at.hamali_charge, v.vehicle_no, p.to_address, ${parcelColumns('p')},
          COALESCE((SELECT SUM(dp.amount) FROM driver_payment dp WHERE dp.parcel_id = p.parcel_id), 0) AS collected
   FROM add_tripsheet at
   JOIN parcel p ON p.parcel_id = at.fk_parcel_id
   LEFT JOIN add_vehical v ON v.vehical_id = at.fk_vehicle_id`;

interface PaymentRow {
  id: number;
  parcel_id: number;
  emp_id: number;
  mode: string;
  amount: string | number;
  transaction_no: string | null;
  screenshot: string | null;
  created_at: string | Date;
}

const toPayment = (r: PaymentRow): DriverPaymentRecord => ({
  id: Number(r.id),
  parcelId: Number(r.parcel_id),
  empId: Number(r.emp_id),
  mode: (r.mode === 'upi' ? 'upi' : 'cash') as PaymentMode,
  amount: toNumber(r.amount),
  transactionNo: r.transaction_no,
  screenshot: r.screenshot,
  createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
});

const PAYMENT_COLUMNS = 'id, parcel_id, emp_id, mode, amount, transaction_no, screenshot, created_at';

export function createMySqlDriverRepository(db: Db): DriverRepository {
  return {
    async findEmployee(loginId) {
      const rows = await db.query<{ emp_id: number; fname: string; lname: string; contact_number: string; email: string; address: string; join_date: string | Date; username: string }>(
        `SELECT e.emp_id, e.fname, e.lname, e.contact_number, e.email, e.address, e.join_date, ep.username
         FROM emp_password ep JOIN employee e ON e.emp_id = ep.emp_id WHERE ep.id = ? LIMIT 1`,
        [loginId],
      );
      const r = rows[0];
      if (!r) return null;
      return {
        empId: Number(r.emp_id),
        firstName: (r.fname ?? '').trim(),
        lastName: (r.lname ?? '').trim(),
        phone: r.contact_number ?? '',
        email: r.email ?? '',
        address: r.address ?? '',
        joinDate: r.join_date instanceof Date ? r.join_date.toISOString().slice(0, 10) : String(r.join_date ?? '').slice(0, 10),
        username: r.username,
      };
    },

    async parcels(key, from, to) {
      return db.query<DriverParcelRow>(
        `${SELECT_PARCEL} WHERE ${TRIP_DRIVER} = ? AND at.assigned_date BETWEEN ? AND ?
         ORDER BY at.assigned_date DESC, p.to_place_name, p.parcel_id`,
        [key, from, to],
      );
    },

    async parcel(key, parcelId) {
      const rows = await db.query<DriverParcelRow>(
        `${SELECT_PARCEL} WHERE ${TRIP_DRIVER} = ? AND p.parcel_id = ? ORDER BY at.assigned_date DESC LIMIT 1`,
        [key, parcelId],
      );
      return rows[0] ?? null;
    },

    async payments(parcelId) {
      const rows = await db.query<PaymentRow>(`SELECT ${PAYMENT_COLUMNS} FROM driver_payment WHERE parcel_id = ? ORDER BY id`, [parcelId]);
      return rows.map(toPayment);
    },

    async totalsOn(empId, date) {
      const rows = await db.query<{ mode: string; amount: string | number; n: number }>(
        'SELECT mode, SUM(amount) AS amount, COUNT(*) AS n FROM driver_payment WHERE emp_id = ? AND DATE(created_at) = ? GROUP BY mode',
        [empId, date],
      );
      const out = { cash: 0, upi: 0, count: 0 };
      for (const r of rows) {
        if (r.mode === 'upi') out.upi += toNumber(r.amount);
        else out.cash += toNumber(r.amount);
        out.count += Number(r.n);
      }
      return out;
    },

    async record(i) {
      return db.tx(async (q) => {
        // Lock the parcel so two collections cannot both see the same amount due.
        const owned = await q.query<{ total_amount: string | null; status_of_amount: string | null }>(
          `SELECT p.total_amount, p.status_of_amount FROM parcel p
           WHERE p.parcel_id = ? AND EXISTS (SELECT 1 FROM add_tripsheet at WHERE at.fk_parcel_id = p.parcel_id AND ${TRIP_DRIVER} = ?)
           FOR UPDATE`,
          [i.parcelId, i.driverKey],
        );
        const p = owned[0];
        if (!p) return { kind: 'not_found' } as const;
        const total = toNumber(p.total_amount);
        const sum = await q.query<{ s: string | number | null }>('SELECT COALESCE(SUM(amount), 0) AS s FROM driver_payment WHERE parcel_id = ?', [i.parcelId]);
        const collected = toNumber(sum[0]?.s);
        const due = Number(p.status_of_amount) === 1 ? Math.max(0, Math.round((total - collected) * 100) / 100) : 0;
        if (i.amount > due + 0.001) return { kind: 'overpay', due } as const;
        const ins = await q.exec(
          'INSERT INTO driver_payment (parcel_id, emp_id, mode, amount, transaction_no, screenshot) VALUES (?, ?, ?, ?, ?, ?)',
          [i.parcelId, i.empId, i.mode, i.amount, i.transactionNo, i.screenshot],
        );
        const newCollected = Math.round((collected + i.amount) * 100) / 100;
        const settled = newCollected >= total - 0.001;
        const pending = settled ? 0 : Math.round((total - newCollected) * 100) / 100;
        await q.exec(
          'UPDATE parcel SET amt_paid = ?, amt_pending = ?, status_of_amount = ?, isPaid = ? WHERE parcel_id = ?',
          [String(settled ? total : newCollected), String(pending), settled ? '2' : '1', settled ? 1 : 0, i.parcelId],
        );
        const row = await q.query<PaymentRow>(`SELECT ${PAYMENT_COLUMNS} FROM driver_payment WHERE id = ?`, [ins.insertId]);
        return { kind: 'ok', payment: toPayment(row[0] as PaymentRow) } as const;
      });
    },

    async returnParcel(i) {
      return db.tx(async (q) => {
        const rows = await q.query<{ parcel_id: number; fk_vehicle_id: number | null; vehicle_no: string | null; assigned_date: string | Date | null }>(
          `SELECT p.parcel_id, at.fk_vehicle_id, v.vehicle_no, at.assigned_date
           FROM parcel p JOIN add_tripsheet at ON at.fk_parcel_id = p.parcel_id
           LEFT JOIN add_vehical v ON v.vehical_id = at.fk_vehicle_id
           WHERE p.parcel_id = ? AND ${TRIP_DRIVER} = ? ORDER BY at.assigned_date DESC LIMIT 1 FOR UPDATE`,
          [i.parcelId, i.driverKey],
        );
        const trip = rows[0];
        if (!trip) return { kind: 'not_found' } as const;
        const sum = await q.query<{ s: string | number | null }>('SELECT COALESCE(SUM(amount), 0) AS s FROM driver_payment WHERE parcel_id = ?', [i.parcelId]);
        const date = trip.assigned_date instanceof Date ? trip.assigned_date.toISOString().slice(0, 10) : trip.assigned_date ? String(trip.assigned_date).slice(0, 10) : null;
        const ins = await q.exec(
          `INSERT INTO parcel_return (parcel_id, emp_id, driver_name, vehicle_id, vehicle_no, assigned_date, reason, note, amt_collected)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [i.parcelId, i.empId, i.driverName, trip.fk_vehicle_id, trip.vehicle_no, date, i.reason, i.note, toNumber(sum[0]?.s)],
        );
        await q.exec('DELETE FROM add_tripsheet WHERE fk_parcel_id = ?', [i.parcelId]);
        await q.exec("UPDATE parcel SET parcel_status = '1' WHERE parcel_id = ?", [i.parcelId]);
        const saved = await q.query<{ id: number; returned_at: string | Date }>('SELECT id, returned_at FROM parcel_return WHERE id = ?', [ins.insertId]);
        const at = saved[0]?.returned_at;
        return { kind: 'ok', record: { id: ins.insertId, parcelId: i.parcelId, reason: i.reason as ReturnReason, note: i.note ?? '', returnedAt: at instanceof Date ? at.toISOString() : String(at ?? '') } } as const;
      });
    },

    async findPayment(id) {
      const rows = await db.query<PaymentRow>(`SELECT ${PAYMENT_COLUMNS} FROM driver_payment WHERE id = ? LIMIT 1`, [id]);
      return rows[0] ? toPayment(rows[0]) : null;
    },
  };
}
