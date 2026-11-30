import type { Db } from '../../core/db.js';
import { toDbNumber, toNumber } from '../../core/convert.js';
import type { Employee, EmployeeDocs, EmployeeFields, EmployeeFilter } from './employees.types.js';

export interface EmployeesRepository {
  list(filter: EmployeeFilter): Promise<Employee[]>;
  get(id: number): Promise<Employee | null>;
  create(fields: EmployeeFields, docs: EmployeeDocs): Promise<number>;
  update(id: number, fields: EmployeeFields, docs: EmployeeDocs): Promise<boolean>;
  /** Cascade (attendance, salary details, advances, employee) in one transaction. */
  remove(id: number): Promise<boolean>;
  departmentExists(id: number): Promise<boolean>;
  positionExists(id: number): Promise<boolean>;
}

interface Row {
  emp_id: number;
  fname: string;
  lname: string;
  address: string;
  email: string;
  dob: string;
  contact_number: string;
  join_date: string;
  monthly_salary: string;
  dept_id: number;
  position_id: number;
  pan: string;
  licence: string;
  username: string;
  dept_name: string | null;
  position_name: string | null;
}

// Explicit column list: the `password` column is never selected.
const SELECT = `SELECT e.emp_id, e.fname, e.lname, e.address, e.email, e.dob, e.contact_number, e.join_date, e.monthly_salary,
    e.dept_id, e.position_id, e.pan, e.licence, e.username, d.dept_name, p.position_name
  FROM employee e
  LEFT JOIN department d ON d.dept_id = e.dept_id
  LEFT JOIN \`position\` p ON p.position_id = e.position_id`;

const toDto = (r: Row): Employee => ({
  id: r.emp_id,
  fname: r.fname,
  lname: r.lname,
  address: r.address,
  email: r.email,
  dob: r.dob,
  contactNumber: r.contact_number,
  joinDate: r.join_date,
  monthlySalary: toNumber(r.monthly_salary),
  departmentId: r.dept_id,
  positionId: r.position_id,
  pan: r.pan,
  licence: r.licence,
  username: r.username,
  departmentName: r.dept_name ?? '',
  positionName: r.position_name ?? '',
});

export function createMySqlEmployeesRepository(db: Db): EmployeesRepository {
  const fieldParams = (f: EmployeeFields) => [
    f.fname, f.lname, f.address, f.email, f.dob, f.contactNumber, f.joinDate, toDbNumber(f.monthlySalary), f.departmentId, f.positionId,
  ];
  return {
    async list(filter) {
      const where: string[] = [];
      const params: string[] = [];
      if (filter.from) { where.push('e.join_date >= ?'); params.push(filter.from); }
      if (filter.to) { where.push('e.join_date <= ?'); params.push(filter.to); }
      const sql = `${SELECT}${where.length ? ` WHERE ${where.join(' AND ')}` : ''} ORDER BY e.emp_id`;
      return (await db.query<Row>(sql, params)).map(toDto);
    },
    async get(id) {
      const rows = await db.query<Row>(`${SELECT} WHERE e.emp_id = ?`, [id]);
      return rows[0] ? toDto(rows[0]) : null;
    },
    async create(f, docs) {
      const res = await db.exec(
        `INSERT INTO employee (fname, lname, address, email, dob, contact_number, join_date, monthly_salary, dept_id, position_id,
           pan, licence, username, password) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', '')`,
        [...fieldParams(f), docs.pan, docs.licence],
      );
      return res.insertId;
    },
    async update(id, f, docs) {
      const res = await db.exec(
        `UPDATE employee SET fname = ?, lname = ?, address = ?, email = ?, dob = ?, contact_number = ?, join_date = ?,
           monthly_salary = ?, dept_id = ?, position_id = ?, pan = ?, licence = ? WHERE emp_id = ?`,
        [...fieldParams(f), docs.pan, docs.licence, id],
      );
      return res.affectedRows > 0;
    },
    async remove(id) {
      return db.tx(async (q) => {
        await q.exec('DELETE FROM add_attendance WHERE emp_id = ?', [id]);
        await q.exec('DELETE FROM salary_details WHERE fk_emp_id = ?', [id]);
        await q.exec('DELETE FROM advance_salry WHERE fk_emp_id = ?', [id]);
        return (await q.exec('DELETE FROM employee WHERE emp_id = ?', [id])).affectedRows > 0;
      });
    },
    async departmentExists(id) {
      return (await db.query('SELECT 1 AS x FROM department WHERE dept_id = ? LIMIT 1', [id])).length > 0;
    },
    async positionExists(id) {
      return (await db.query('SELECT 1 AS x FROM `position` WHERE position_id = ? LIMIT 1', [id])).length > 0;
    },
  };
}
