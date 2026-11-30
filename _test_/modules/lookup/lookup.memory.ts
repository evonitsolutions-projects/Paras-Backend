import type { LookupRepository } from '../../../src/modules/lookup/lookup.repository.js';
import type { LookupOption } from '../../../src/modules/lookup/lookup.types.js';

export interface LookupSeed {
  customers?: { id: number; name: string; phone: string }[];
  cities?: LookupOption[];
  materials?: LookupOption[];
  vehicleTypes?: LookupOption[];
}

const match = (q: string, ...texts: string[]) => texts.some((t) => t.toLowerCase().includes(q.toLowerCase()));

export function createMemoryLookupRepository(seed: LookupSeed = {}): LookupRepository & { calls: { q: string; limit: number }[] } {
  const calls: { q: string; limit: number }[] = [];
  const pick = (rows: LookupOption[], q: string, limit: number) => { calls.push({ q, limit }); return rows.filter((r) => match(q, r.label)).slice(0, limit); };
  return {
    calls,
    async customers(q, limit) {
      calls.push({ q, limit });
      return (seed.customers ?? []).filter((c) => match(q, c.name, c.phone)).slice(0, limit).map((c) => ({ value: c.id, label: c.name }));
    },
    async cities(q, limit) { return pick(seed.cities ?? [], q, limit); },
    async materials(q, limit) { return pick(seed.materials ?? [], q, limit); },
    async vehicleTypes(q, limit) { return pick(seed.vehicleTypes ?? [], q, limit); },
  };
}
