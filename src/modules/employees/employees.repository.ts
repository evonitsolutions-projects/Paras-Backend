import type { Db, Queryable } from '../../core/db.js';
import { toDbNumber, toNumber } from '../../core/convert.js';
import type { Employee, EmployeeDocs, EmployeeFields, EmployeeFilter, LoginWrite } from './employees.types.js';
import type { EmployeeRole } from '../../core/roles.js';

export interface EmployeesRepository {
  list(filter: EmployeeFilter): Promise<Employee[]>;
  get(id: number): Promise<Employee | null>;
  /** `login` undefined leaves emp_password alone. Employee and login are written in one transaction. */
  create(fields: EmployeeFields, docs: EmployeeDocs, login?: LoginWrite): Promise<number>;
  update(id: number, fields: EmployeeFields, docs: EmployeeDocs, login?: LoginWrite): Promise<boolean>;
  /** True when another account (an admin, or an employee other than `exceptEmpId`) has this username. */
  usernameTaken(username: string, exceptEmpId?: number): Promise<boolean>;
  /** Cascade (login, attendance, salary details, advances, employee) in one transaction. */
  remove(id: number): Promise<boolean>;
  /** null when there is no such department / position. */
  departmentName(id: number): Promise<string | null>;
  positionName(id: number): Promise<string | null>;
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
  login_username: string | null;
  login_role: EmployeeRole | null;
}

// Explicit column list: no `password` column (employee's or emp_password's) is never selected.
const SELECT = `SELECT e.emp_id, e.fname, e.lname, e.address, e.email, e.dob, e.contact_number, e.join_date, e.monthly_salary,
    e.dept_id, e.position_id, e.pan, e.licence, e.username, d.dept_name, p.position_name,
    l.username AS login_username, l.role AS login_role
  FROM employee e
  LEFT JOIN department d ON d.dept_id = e.dept_id
  LEFT JOIN \`position\` p ON p.position_id = e.position_id
  LEFT JOIN emp_password l ON l.emp_id = e.emp_id`;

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
  login: r.login_username && r.login_role ? { username: r.login_username, role: r.login_role } : null,
  departmentName: r.dept_name ?? '',
  positionName: r.position_name ?? '',
});

async function writeLogin(q: Queryable, empId: number, login: LoginWrite | undefined): Promise<void> {
  if (login === undefined) return;
  if (login === null) {
    await q.exec('DELETE FROM emp_password WHERE emp_id = ?', [empId]);
    return;
  }
  const { username, role, passwordHash } = login;
  const existing = await q.query('SELECT id FROM emp_password WHERE emp_id = ? LIMIT 1', [empId]);
  if (existing.length === 0) {
    await q.exec('INSERT INTO emp_password (emp_id, username, password, role) VALUES (?, ?, ?, ?)', [empId, username, passwordHash ?? '', role]);
  } else if (passwordHash) {
    await q.exec('UPDATE emp_password SET username = ?, role = ?, password = ? WHERE emp_id = ?', [username, role, passwordHash, empId]);
  } else {
    await q.exec('UPDATE emp_password SET username = ?, role = ? WHERE emp_id = ?', [username, role, empId]);
  }
}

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
    async create(f, docs, login) {
      return db.tx(async (q) => {
        const res = await q.exec(
          `INSERT INTO employee (fname, lname, address, email, dob, contact_number, join_date, monthly_salary, dept_id, position_id,
             pan, licence, username, password) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', '')`,
          [...fieldParams(f), docs.pan, docs.licence],
        );
        await writeLogin(q, res.insertId, login);
        return res.insertId;
      });
    },
    async update(id, f, docs, login) {
      return db.tx(async (q) => {
        const res = await q.exec(
          `UPDATE employee SET fname = ?, lname = ?, address = ?, email = ?, dob = ?, contact_number = ?, join_date = ?,
             monthly_salary = ?, dept_id = ?, position_id = ?, pan = ?, licence = ? WHERE emp_id = ?`,
          [...fieldParams(f), docs.pan, docs.licence, id],
        );
        await writeLogin(q, id, login);
        return res.affectedRows > 0;
      });
    },
    async usernameTaken(username, exceptEmpId) {
      const rows = await db.query<{ emp_id: number | null }>('SELECT emp_id FROM emp_password WHERE username = ? LIMIT 1', [username]);
      return rows.length > 0 && (exceptEmpId === undefined || rows[0]!.emp_id !== exceptEmpId);
    },
    async remove(id) {
      return db.tx(async (q) => {
        await q.exec('DELETE FROM emp_password WHERE emp_id = ?', [id]);
        await q.exec('DELETE FROM add_attendance WHERE emp_id = ?', [id]);
        await q.exec('DELETE FROM salary_details WHERE fk_emp_id = ?', [id]);
        await q.exec('DELETE FROM advance_salry WHERE fk_emp_id = ?', [id]);
        return (await q.exec('DELETE FROM employee WHERE emp_id = ?', [id])).affectedRows > 0;
      });
    },
    async departmentName(id) {
      const rows = await db.query<{ name: string }>('SELECT dept_name AS name FROM department WHERE dept_id = ? LIMIT 1', [id]);
      return rows[0]?.name ?? null;
    },
    async positionName(id) {
      const rows = await db.query<{ name: string }>('SELECT position_name AS name FROM `position` WHERE position_id = ? LIMIT 1', [id]);
      return rows[0]?.name ?? null;
    },
  };
}
