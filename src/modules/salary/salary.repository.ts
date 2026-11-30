import type { Db, Queryable } from '../../core/db.js';
import { toDbNumber, toNumber } from '../../core/convert.js';
import type { NewSalary, SalaryFacts, SalaryRecord } from './salary.types.js';

/** Operations usable inside or outside a transaction. */
export interface SalaryCore {
  /** null when the employee does not exist. */
  getFacts(employeeId: number, from: string, to: string): Promise<SalaryFacts | null>;
  insert(input: NewSalary): Promise<number>;
  get(id: number): Promise<SalaryRecord | null>;
}

export interface SalaryRepository extends SalaryCore {
  list(from?: string, to?: string): Promise<SalaryRecord[]>;
  /** Runs fn atomically; the employee row is locked so concurrent gives cannot both pass the "already paid" check. */
  tx<T>(fn: (core: SalaryCore) => Promise<T>): Promise<T>;
}

interface RecRow { id: number; fk_emp_id: number; fname: string | null; lname: string | null; from_date: string; to_date: string; total_salary: string; given_date: string; status: string }

const RECORD_SELECT = `SELECT s.id, s.fk_emp_id, e.fname, e.lname, s.from_date, s.to_date, s.total_salary, s.given_date, s.status
  FROM salary_details s LEFT JOIN employee e ON e.emp_id = s.fk_emp_id`;

const toRecord = (r: RecRow): SalaryRecord => ({
  id: r.id,
  employeeId: r.fk_emp_id,
  employeeName: `${r.fname ?? ''} ${r.lname ?? ''}`.trim(),
  from: r.from_date,
  to: r.to_date,
  total: toNumber(r.total_salary),
  givenDate: r.given_date,
  status: r.status,
});

function makeCore(q: Queryable, lock: boolean): SalaryCore {
  return {
    async getFacts(employeeId, from, to) {
      if (lock) await q.query('SELECT emp_id FROM employee WHERE emp_id = ? FOR UPDATE', [employeeId]);
      const emp = await q.query<{ fname: string; lname: string; dept_name: string | null; position_name: string | null; per_day_salary: string | null }>(
        `SELECT e.fname, e.lname, d.dept_name, p.position_name, p.per_day_salary
         FROM employee e
         LEFT JOIN department d ON d.dept_id = e.dept_id
         LEFT JOIN \`position\` p ON p.position_id = e.position_id
         WHERE e.emp_id = ?`,
        [employeeId],
      );
      const e = emp[0];
      if (!e) return null;
      const att = await q.query<{ n: number | string; present: number | string | null; absent: number | string | null }>(
        `SELECT COUNT(*) AS n, SUM(status = '1') AS present, SUM(status = '0') AS absent
         FROM add_attendance WHERE emp_id = ? AND date BETWEEN ? AND ?`,
        [employeeId, from, to],
      );
      const adv = await q.query<{ amount: string }>(
        "SELECT amount FROM advance_salry WHERE fk_emp_id = ? AND status = '0' AND date BETWEEN ? AND ?",
        [employeeId, from, to],
      );
      const paid = await q.query(
        "SELECT 1 AS x FROM salary_details WHERE fk_emp_id = ? AND status = 'Paid' AND given_date BETWEEN ? AND ? LIMIT 1",
        [employeeId, from, to],
      );
      return {
        employeeId,
        name: `${e.fname} ${e.lname}`,
        department: e.dept_name ?? '',
        position: e.position_name ?? '',
        perDay: toNumber(e.per_day_salary),
        present: Number(att[0]?.present ?? 0),
        absent: Number(att[0]?.absent ?? 0),
        attendanceRows: Number(att[0]?.n ?? 0),
        advance: adv.reduce((sum, a) => sum + toNumber(a.amount), 0),
        paid: paid.length > 0,
      };
    },
    async insert(i) {
      const res = await q.exec(
        "INSERT INTO salary_details (fk_emp_id, from_date, to_date, total_salary, given_date, status) VALUES (?, ?, ?, ?, ?, 'Paid')",
        [i.employeeId, i.from, i.to, toDbNumber(i.total), i.givenDate],
      );
      return res.insertId;
    },
    async get(id) {
      const rows = await q.query<RecRow>(`${RECORD_SELECT} WHERE s.id = ?`, [id]);
      return rows[0] ? toRecord(rows[0]) : null;
    },
  };
}

export function createMySqlSalaryRepository(db: Db): SalaryRepository {
  return {
    ...makeCore(db, false),
    async list(from, to) {
      const where: string[] = [];
      const params: string[] = [];
      if (from) { where.push('s.given_date >= ?'); params.push(from); }
      if (to) { where.push('s.given_date <= ?'); params.push(to); }
      const sql = `${RECORD_SELECT}${where.length ? ` WHERE ${where.join(' AND ')}` : ''} ORDER BY s.given_date DESC, s.id DESC`;
      return (await db.query<RecRow>(sql, params)).map(toRecord);
    },
    tx: (fn) => db.tx((q) => fn(makeCore(q, true))),
  };
}
