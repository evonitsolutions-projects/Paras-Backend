import type { Db } from '../../core/db.js';
import { toDbNumber, toNumber } from '../../core/convert.js';
import type { Advance, AdvanceStatus, NewAdvance } from './advances.types.js';

export interface AdvancesRepository {
  list(status?: AdvanceStatus): Promise<Advance[]>;
  get(id: number): Promise<Advance | null>;
  employeeExists(employeeId: number): Promise<boolean>;
  create(input: NewAdvance): Promise<number>;
  /** Marks ALL not-returned advances of the employee as returned (PHP behaviour). Returns rows changed. */
  markReturned(employeeId: number): Promise<number>;
}

interface Row { id: number; fk_emp_id: number; fname: string | null; lname: string | null; amount: string; purpose: string; date: string; status: string }

const SELECT = `SELECT a.id, a.fk_emp_id, e.fname, e.lname, a.amount, a.purpose, a.date, a.status
  FROM advance_salry a LEFT JOIN employee e ON e.emp_id = a.fk_emp_id`;

const toDto = (r: Row): Advance => ({
  id: r.id,
  employeeId: r.fk_emp_id,
  employeeName: `${r.fname ?? ''} ${r.lname ?? ''}`.trim(),
  amount: toNumber(r.amount),
  purpose: r.purpose,
  date: r.date,
  status: (Number(r.status) === 1 ? 1 : 0) as AdvanceStatus,
});

export function createMySqlAdvancesRepository(db: Db): AdvancesRepository {
  return {
    async list(status) {
      const rows =
        status === undefined
          ? await db.query<Row>(`${SELECT} ORDER BY a.id DESC`)
          : await db.query<Row>(`${SELECT} WHERE a.status = ? ORDER BY a.id DESC`, [String(status)]);
      return rows.map(toDto);
    },
    async get(id) {
      const rows = await db.query<Row>(`${SELECT} WHERE a.id = ?`, [id]);
      return rows[0] ? toDto(rows[0]) : null;
    },
    async employeeExists(employeeId) {
      return (await db.query('SELECT 1 AS x FROM employee WHERE emp_id = ? LIMIT 1', [employeeId])).length > 0;
    },
    async create(i) {
      const res = await db.exec(
        "INSERT INTO advance_salry (fk_emp_id, amount, purpose, date, status) VALUES (?, ?, ?, ?, '0')",
        [i.employeeId, toDbNumber(i.amount), i.purpose, i.date],
      );
      return res.insertId;
    },
    async markReturned(employeeId) {
      return (await db.exec("UPDATE advance_salry SET status = '1' WHERE fk_emp_id = ? AND status = '0'", [employeeId])).affectedRows;
    },
  };
}
