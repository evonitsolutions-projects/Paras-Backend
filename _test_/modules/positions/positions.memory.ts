import type { PositionsRepository } from '../../../src/modules/positions/positions.repository.js';
import type { Position } from '../../../src/modules/positions/positions.types.js';

export function createMemoryPositionsRepository(seed: Position[] = []): PositionsRepository & { rows: Position[] } {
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
