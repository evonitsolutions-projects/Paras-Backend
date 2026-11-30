import type { MembersRepository } from '../../../src/modules/members/members.repository.js';
import type { Member } from '../../../src/modules/members/members.types.js';

export function createMemoryMembersRepository(seed: Member[] = []): MembersRepository & { rows: Member[] } {
  const rows = seed.map((r) => ({ ...r }));
  let next = rows.reduce((m, r) => Math.max(m, r.id), 0) + 1;
  return {
    rows,
    async list() { return rows.map((r) => ({ ...r })).sort((a, b) => b.id - a.id); },
    async findById(id) { const r = rows.find((x) => x.id === id); return r ? { ...r } : null; },
    async create(input) { const id = next++; rows.push({ id, ...input, state: '', pincode: '' }); return id; },
    async update(id, input) { const r = rows.find((x) => x.id === id); if (!r) return false; Object.assign(r, input); return true; },
    async remove(id) { const i = rows.findIndex((x) => x.id === id); if (i < 0) return false; rows.splice(i, 1); return true; },
  };
}
