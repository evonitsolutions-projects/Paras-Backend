import type { EmployeesRepository } from '../../../src/modules/employees/employees.repository.js';
import type { Employee, LoginWrite } from '../../../src/modules/employees/employees.types.js';

type Login = NonNullable<LoginWrite> & { passwordHash: string };

export function sampleEmployee(over: Partial<Employee> = {}): Employee {
  return {
    id: 1, fname: 'Ravi', lname: 'Patil', address: 'Pune', email: 'ravi@x.com', dob: '1990-01-01', contactNumber: '9825012345',
    joinDate: '2024-01-01', monthlySalary: 15000, departmentId: 2, positionId: 1, pan: 'pan-old.pdf', licence: '', username: '', login: null,
    departmentName: 'DRIVER', positionName: 'DRIVER', ...over,
  };
}

export function createMemoryEmployeesRepository(
  seed: Employee[] = [],
  refs: { departments: Record<number, string>; positions: Record<number, string> } = {
    departments: { 1: 'OFFICE', 2: 'VEHICLE STAFF', 3: 'Trip Sheet Assigner' },
    positions: { 1: 'DRIVER', 2: 'HELPER' },
  },
): EmployeesRepository & { rows: Employee[]; logins: Map<number, Login> } {
  const logins = new Map<number, Login>();
  const save = (id: number, l: LoginWrite | undefined) => {
    if (l === null) logins.delete(id);
    else if (l) logins.set(id, { ...l, passwordHash: l.passwordHash ?? logins.get(id)?.passwordHash ?? '' });
  };
  const dto = (e: Employee): Employee => {
    const l = logins.get(e.id);
    return { ...e, login: l ? { username: l.username, role: l.role } : null };
  };
  const rows = seed.map((e) => ({ ...e }));
  let next = Math.max(0, ...rows.map((r) => r.id)) + 1;
  return {
    rows,
    logins,
    async usernameTaken(username, exceptEmpId) {
      return [...logins].some(([id, l]) => id !== exceptEmpId && l.username.toLowerCase() === username.toLowerCase());
    },
    async list(f) {
      return rows.filter((e) => (!f.from || e.joinDate >= f.from) && (!f.to || e.joinDate <= f.to)).map(dto);
    },
    async get(id) {
      const e = rows.find((r) => r.id === id);
      return e ? dto(e) : null;
    },
    async create(f, docs, login) {
      const id = next++;
      rows.push({ ...f, ...docs, id, username: '', login: null, departmentName: '', positionName: '' });
      save(id, login);
      return id;
    },
    async update(id, f, docs, login) {
      const i = rows.findIndex((r) => r.id === id);
      if (i < 0) return false;
      rows[i] = { ...rows[i]!, ...f, ...docs };
      save(id, login);
      return true;
    },
    async remove(id) {
      const i = rows.findIndex((r) => r.id === id);
      if (i < 0) return false;
      rows.splice(i, 1);
      logins.delete(id);
      return true;
    },
    async departmentName(id) {
      return refs.departments[id] ?? null;
    },
    async positionName(id) {
      return refs.positions[id] ?? null;
    },
  };
}
