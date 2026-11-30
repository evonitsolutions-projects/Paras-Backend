import type { DepartmentsRepository } from '../../../src/modules/departments/departments.repository.js';
import type { Department } from '../../../src/modules/departments/departments.types.js';

export function createMemoryDepartmentsRepository(seed: Department[] = []): DepartmentsRepository & { rows: Department[] } {
  const rows = seed.map((r) => ({ ...r }));
  let next = rows.reduce((m, r) => Math.max(m, r.id), 0) + 1;
  return {
    rows,
    async list() { return rows.map((r) => ({ ...r })).sort((a, b) => b.id - a.id); },
    async create(input) { const id = next++; rows.push({ id, ...input }); return id; },
    async update(id, input) { const r = rows.find((x) => x.id === id); if (!r) return false; Object.assign(r, input); return true; },
    async remove(id) { const i = rows.findIndex((x) => x.id === id); if (i < 0) return false; rows.splice(i, 1); return true; },
  };
}
