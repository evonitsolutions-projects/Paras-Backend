import type { GroupsRepository } from '../../../src/modules/groups/groups.repository.js';
import type { Group } from '../../../src/modules/groups/groups.types.js';

export interface MemberPair { groupId: number; customerId: number }

export function createMemoryGroupsRepository(seed: Group[] = [], pairs: MemberPair[] = []): GroupsRepository & { rows: Group[]; pairs: MemberPair[] } {
  const rows = seed.map((r) => ({ ...r }));
  const links = pairs.map((p) => ({ ...p }));
  let next = rows.reduce((m, r) => Math.max(m, r.id), 0) + 1;
  return {
    rows,
    pairs: links,
    async list() { return rows.map((r) => ({ ...r })).sort((a, b) => b.id - a.id); },
    async findById(id) { const r = rows.find((x) => x.id === id); return r ? { ...r } : null; },
    async create(input, date) { const id = next++; rows.push({ id, ...input, date }); return id; },
    async update(id, input) { const r = rows.find((x) => x.id === id); if (!r) return false; Object.assign(r, input); return true; },
    async remove(id) {
      const i = rows.findIndex((x) => x.id === id);
      if (i < 0) return false;
      rows.splice(i, 1);
      for (let k = links.length - 1; k >= 0; k--) if (links[k]!.groupId === id) links.splice(k, 1);
      return true;
    },
    async memberIds(groupId) { return links.filter((p) => p.groupId === groupId).map((p) => p.customerId); },
    async addMembers(groupId, ids) {
      let added = 0;
      for (const customerId of ids) {
        if (links.some((p) => p.groupId === groupId && p.customerId === customerId)) continue;
        links.push({ groupId, customerId });
        added++;
      }
      return added;
    },
    async removeMember(groupId, customerId) {
      const i = links.findIndex((p) => p.groupId === groupId && p.customerId === customerId);
      if (i < 0) return false;
      links.splice(i, 1);
      return true;
    },
    async dropCustomer(customerId) {
      for (let k = links.length - 1; k >= 0; k--) if (links[k]!.customerId === customerId) links.splice(k, 1);
    },
  };
}
