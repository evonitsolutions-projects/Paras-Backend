import type { Db } from '../../core/db.js';
import type { AttendanceEntry, AttendanceRecord, AttendanceStatus, AttendanceSummaryRow } from './attendance.types.js';

export interface AttendanceRepository {
  list(from?: string, to?: string): Promise<AttendanceRecord[]>;
  countForDate(date: string): Promise<number>;
  /** Employees that exist, restricted to the given ids. */
  existingEmployeeIds(ids: number[]): Promise<number[]>;
  insertForDate(date: string, entries: AttendanceEntry[]): Promise<void>;
  /** Employees with at least one attendance row ever, with Present/Absent counts inside [from, to]. */
  summary(from: string, to: string): Promise<AttendanceSummaryRow[]>;
  employeeName(employeeId: number): Promise<string | null>;
  forEmployee(employeeId: number, from: string, to: string): Promise<AttendanceRecord[]>;
}

interface RecRow { id: number; emp_id: number; date: string; status: string }
const toRec = (r: RecRow): AttendanceRecord => ({ id: r.id, employeeId: r.emp_id, date: r.date, status: (Number(r.status) === 1 ? 1 : 0) as AttendanceStatus });

export function createMySqlAttendanceRepository(db: Db): AttendanceRepository {
  return {
    async list(from, to) {
      const where: string[] = [];
      const params: string[] = [];
      if (from) { where.push('date >= ?'); params.push(from); }
      if (to) { where.push('date <= ?'); params.push(to); }
      const sql = `SELECT id, emp_id, date, status FROM add_attendance${where.length ? ` WHERE ${where.join(' AND ')}` : ''} ORDER BY date, id`;
      return (await db.query<RecRow>(sql, params)).map(toRec);
    },
    async countForDate(date) {
      const rows = await db.query<{ n: number }>('SELECT COUNT(*) AS n FROM add_attendance WHERE date = ?', [date]);
      return Number(rows[0]?.n ?? 0);
    },
    async existingEmployeeIds(ids) {
      if (!ids.length) return [];
      const rows = await db.query<{ emp_id: number }>('SELECT emp_id FROM employee WHERE emp_id IN (?)', [ids]);
      return rows.map((r) => r.emp_id);
    },
    async insertForDate(date, entries) {
      await db.tx(async (q) => {
        for (const e of entries) {
          await q.exec('INSERT INTO add_attendance (emp_id, date, status) VALUES (?, ?, ?)', [e.employeeId, date, String(e.status)]);
        }
      });
    },
    async summary(from, to) {
      const rows = await db.query<{ emp_id: number; fname: string; lname: string; present: string | number; absent: string | number }>(
        `SELECT e.emp_id, e.fname, e.lname,
           SUM(a.date BETWEEN ? AND ? AND a.status = '1') AS present,
           SUM(a.date BETWEEN ? AND ? AND a.status = '0') AS absent
         FROM employee e JOIN add_attendance a ON a.emp_id = e.emp_id
         GROUP BY e.emp_id, e.fname, e.lname ORDER BY e.emp_id`,
        [from, to, from, to],
      );
      return rows.map((r) => ({ employeeId: r.emp_id, name: `${r.fname} ${r.lname}`, present: Number(r.present ?? 0), absent: Number(r.absent ?? 0) }));
    },
    async employeeName(employeeId) {
      const rows = await db.query<{ fname: string; lname: string }>('SELECT fname, lname FROM employee WHERE emp_id = ?', [employeeId]);
      return rows[0] ? `${rows[0].fname} ${rows[0].lname}` : null;
    },
    async forEmployee(employeeId, from, to) {
      const rows = await db.query<RecRow>(
        'SELECT id, emp_id, date, status FROM add_attendance WHERE emp_id = ? AND date BETWEEN ? AND ? ORDER BY id',
        [employeeId, from, to],
      );
      return rows.map(toRec);
    },
  };
}
