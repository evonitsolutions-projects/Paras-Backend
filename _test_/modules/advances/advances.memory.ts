import type { AdvancesRepository } from '../../../src/modules/advances/advances.repository.js';
import type { Advance } from '../../../src/modules/advances/advances.types.js';

export function createMemoryAdvancesRepository(employeeIds: number[] = [], seed: Advance[] = []): AdvancesRepository & { rows: Advance[] } {
  const rows = seed.map((a) => ({ ...a }));
  let next = Math.max(0, ...rows.map((r) => r.id)) + 1;
  return {
    rows,
    async list(status) {
      return rows.filter((a) => status === undefined || a.status === status).map((a) => ({ ...a })).sort((a, b) => b.id - a.id);
    },
    async get(id) {
      const a = rows.find((r) => r.id === id);
      return a ? { ...a } : null;
    },
    async employeeExists(id) {
      return employeeIds.includes(id);
    },
    async create(i) {
      const id = next++;
      rows.push({ id, employeeId: i.employeeId, employeeName: `Emp ${i.employeeId}`, amount: i.amount, purpose: i.purpose, date: i.date, status: 0 });
      return id;
    },
    async markReturned(employeeId) {
      let n = 0;
      for (const a of rows) if (a.employeeId === employeeId && a.status === 0) { a.status = 1; n++; }
      return n;
    },
  };
}
