import type { EmployeesRepository } from '../../../src/modules/employees/employees.repository.js';
import type { Employee } from '../../../src/modules/employees/employees.types.js';

export function sampleEmployee(over: Partial<Employee> = {}): Employee {
  return {
    id: 1, fname: 'Ravi', lname: 'Patil', address: 'Pune', email: 'ravi@x.com', dob: '1990-01-01', contactNumber: '9825012345',
    joinDate: '2024-01-01', monthlySalary: 15000, departmentId: 2, positionId: 1, pan: 'pan-old.pdf', licence: '', username: '',
    departmentName: 'DRIVER', positionName: 'DRIVER', ...over,
  };
}

export function createMemoryEmployeesRepository(
  seed: Employee[] = [],
  refs: { departments?: number[]; positions?: number[] } = { departments: [1, 2], positions: [1, 2] },
): EmployeesRepository & { rows: Employee[] } {
  const rows = seed.map((e) => ({ ...e }));
  let next = Math.max(0, ...rows.map((r) => r.id)) + 1;
  return {
    rows,
    async list(f) {
      return rows.filter((e) => (!f.from || e.joinDate >= f.from) && (!f.to || e.joinDate <= f.to)).map((e) => ({ ...e }));
    },
    async get(id) {
      const e = rows.find((r) => r.id === id);
      return e ? { ...e } : null;
    },
    async create(f, docs) {
      const id = next++;
      rows.push({ ...f, ...docs, id, username: '', departmentName: '', positionName: '' });
      return id;
    },
    async update(id, f, docs) {
      const i = rows.findIndex((r) => r.id === id);
      if (i < 0) return false;
      rows[i] = { ...rows[i]!, ...f, ...docs };
      return true;
    },
    async remove(id) {
      const i = rows.findIndex((r) => r.id === id);
      if (i < 0) return false;
      rows.splice(i, 1);
      return true;
    },
    async departmentExists(id) {
      return (refs.departments ?? []).includes(id);
    },
    async positionExists(id) {
      return (refs.positions ?? []).includes(id);
    },
  };
}
