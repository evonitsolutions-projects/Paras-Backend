import type { SalaryCore, SalaryRepository } from '../../../src/modules/salary/salary.repository.js';
import type { SalaryFacts, SalaryRecord } from '../../../src/modules/salary/salary.types.js';

export type FactsSeed = Omit<SalaryFacts, 'paid'> & { paid?: boolean };

/** Facts are seeded directly; inserting a record flips `paid` for that employee. */
export function createMemorySalaryRepository(
  facts: FactsSeed[] = [],
  seed: SalaryRecord[] = [],
): SalaryRepository & { rows: SalaryRecord[]; txCount: number } {
  const rows = seed.map((r) => ({ ...r }));
  let next = Math.max(0, ...rows.map((r) => r.id)) + 1;
  const core: SalaryCore = {
    async getFacts(employeeId) {
      const f = facts.find((x) => x.employeeId === employeeId);
      return f ? { ...f, paid: f.paid ?? false } : null;
    },
    async insert(i) {
      const id = next++;
      rows.push({ id, employeeId: i.employeeId, employeeName: facts.find((f) => f.employeeId === i.employeeId)?.name ?? '', from: i.from, to: i.to, total: i.total, givenDate: i.givenDate, status: 'Paid' });
      const f = facts.find((x) => x.employeeId === i.employeeId);
      if (f) f.paid = true;
      return id;
    },
    async get(id) {
      const r = rows.find((x) => x.id === id);
      return r ? { ...r } : null;
    },
  };
  const repo = {
    rows,
    txCount: 0,
    ...core,
    async list(from?: string, to?: string) {
      return rows.filter((r) => (!from || r.givenDate >= from) && (!to || r.givenDate <= to)).map((r) => ({ ...r })).sort((a, b) => b.givenDate.localeCompare(a.givenDate) || b.id - a.id);
    },
    async tx<T>(fn: (c: SalaryCore) => Promise<T>) {
      repo.txCount++;
      return fn(core);
    },
  };
  return repo;
}

export function sampleFacts(over: Partial<FactsSeed> = {}): FactsSeed {
  return { employeeId: 1, name: 'Ravi Patil', department: 'DRIVER', position: 'DRIVER', perDay: 700, present: 10, absent: 2, attendanceRows: 12, advance: 500, ...over };
}
