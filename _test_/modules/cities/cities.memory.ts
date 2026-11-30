import type { CitiesRepository } from '../../../src/modules/cities/cities.repository.js';
import type { City } from '../../../src/modules/cities/cities.types.js';

export function createMemoryCitiesRepository(seed: City[] = []): CitiesRepository & { rows: City[] } {
  const rows = seed.map((r) => ({ ...r }));
  let next = rows.reduce((m, r) => Math.max(m, r.id), 0) + 1;
  return {
    rows,
    async list() { return rows.map((r) => ({ ...r })).sort((a, b) => a.name.localeCompare(b.name)); },
    async findByName(name) { const r = rows.find((x) => x.name.toLowerCase() === name.toLowerCase()); return r ? { ...r } : null; },
    async create(input) { const id = next++; rows.push({ id, ...input }); return id; },
    async update(id, input) { const r = rows.find((x) => x.id === id); if (!r) return false; Object.assign(r, input); return true; },
    async remove(id) { const i = rows.findIndex((x) => x.id === id); if (i < 0) return false; rows.splice(i, 1); return true; },
  };
}
