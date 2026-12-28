import type { Db, SqlValue } from '../../core/db.js';
import { toNumber } from '../../core/convert.js';
import type { ReturnReason } from '../driver/driver.types.js';
import type { ReturnDriverOption, ReturnedParcel, ReturnsListQuery } from './returns.types.js';

export interface ReturnsRepository {
  list(q: ReturnsListQuery): Promise<{ rows: ReturnedParcel[]; total: number }>;
  /** Drivers that have returned at least one parcel, for the filter. */
  drivers(): Promise<ReturnDriverOption[]>;
}

interface Row {
  id: number;
  parcel_id: number;
  reason: string;
  note: string | null;
  emp_id: number;
  driver_name: string;
  vehicle_no: string | null;
  assigned_date: string | Date | null;
  returned_at: string | Date;
  amt_collected: string | number;
  from_full_name: string | null;
  to_full_name: string | null;
  to_place_name: string | null;
  total_amount: string | null;
  parcel_status: string | null;
}

const ymd = (v: string | Date | null): string => (v instanceof Date ? v.toISOString().slice(0, 10) : v ? String(v).slice(0, 10) : '');

const toReturned = (r: Row): ReturnedParcel => ({
  id: Number(r.id),
  parcelId: Number(r.parcel_id),
  reason: r.reason as ReturnReason,
  note: r.note ?? '',
  driverId: Number(r.emp_id),
  driverName: r.driver_name,
  vehicleNo: r.vehicle_no ?? '',
  assignedDate: ymd(r.assigned_date),
  returnedAt: r.returned_at instanceof Date ? r.returned_at.toISOString() : String(r.returned_at),
  collected: toNumber(r.amt_collected),
  consignorName: r.from_full_name ?? '',
  consigneeName: r.to_full_name ?? '',
  toCity: r.to_place_name ?? '',
  total: toNumber(r.total_amount),
  unassigned: Number(r.parcel_status) === 1,
});

export function createMySqlReturnsRepository(db: Db): ReturnsRepository {
  return {
    async list(q) {
      const where: string[] = [];
      const params: SqlValue[] = [];
      if (q.from) { where.push('DATE(r.returned_at) >= ?'); params.push(q.from); }
      if (q.to) { where.push('DATE(r.returned_at) <= ?'); params.push(q.to); }
      if (q.driverId) { where.push('r.emp_id = ?'); params.push(q.driverId); }
      if (q.reason) { where.push('r.reason = ?'); params.push(q.reason); }
      if (q.parcelIds) {
        if (q.parcelIds.length === 0) return { rows: [], total: 0 };
        where.push(`r.parcel_id IN (${q.parcelIds.map(() => '?').join(',')})`);
        params.push(...q.parcelIds);
      }
      const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
      const count = await db.query<{ n: number }>(`SELECT COUNT(*) AS n FROM parcel_return r ${clause}`, params);
      const rows = await db.query<Row>(
        `SELECT r.id, r.parcel_id, r.reason, r.note, r.emp_id, r.driver_name, r.vehicle_no, r.assigned_date, r.returned_at, r.amt_collected,
                p.from_full_name, p.to_full_name, p.to_place_name, p.total_amount, p.parcel_status
         FROM parcel_return r LEFT JOIN parcel p ON p.parcel_id = r.parcel_id
         ${clause} ORDER BY r.returned_at DESC, r.id DESC LIMIT ? OFFSET ?`,
        [...params, q.limit, (q.page - 1) * q.limit],
      );
      return { rows: rows.map(toReturned), total: Number(count[0]?.n ?? 0) };
    },

    async drivers() {
      const rows = await db.query<{ emp_id: number; driver_name: string }>(
        'SELECT emp_id, MAX(driver_name) AS driver_name FROM parcel_return GROUP BY emp_id ORDER BY driver_name',
      );
      return rows.map((r) => ({ id: Number(r.emp_id), name: r.driver_name }));
    },
  };
}
