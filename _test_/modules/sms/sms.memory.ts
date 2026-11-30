import type { SmsRepository } from '../../../src/modules/sms/sms.repository.js';
import type { ParcelPhones, SmsLog } from '../../../src/modules/sms/sms.types.js';

export interface MemorySmsSeed {
  groups?: { id: number; name: string }[];
  /** customer_group_member rows joined with add_customer.cust_phone */
  members?: { groupId: number; customerId: number; phone: string }[];
  parcels?: ParcelPhones[];
  logs?: SmsLog[];
}

export function createMemorySmsRepository(seed: MemorySmsSeed = {}): SmsRepository & { rows: SmsLog[] } {
  const groups = seed.groups ?? [];
  const members = seed.members ?? [];
  const parcels = seed.parcels ?? [];
  const rows = (seed.logs ?? []).map((l) => ({ ...l }));
  let next = Math.max(0, ...rows.map((r) => r.id)) + 1;
  const phones = (list: typeof members) => [...new Set(list.map((m) => m.phone.trim()).filter(Boolean))];
  return {
    rows,
    async list(type) {
      return rows.filter((r) => !type || r.type === type).map((r) => ({ ...r })).sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
    },
    async batches(type) {
      const byDate = new Map<string, { sms: string; count: number }>();
      for (const r of rows.filter((x) => x.type === type)) {
        const b = byDate.get(r.date);
        if (b) b.count++;
        else byDate.set(r.date, { sms: r.sms, count: 1 });
      }
      return [...byDate].map(([date, b]) => ({ date, ...b })).sort((a, b) => b.date.localeCompare(a.date));
    },
    async numbers(type, date) {
      return rows.filter((r) => r.type === type && r.date === date).map((r) => ({ fromPhone: r.fromPhone, toPhone: r.toPhone }));
    },
    async groupExists(id) {
      return groups.some((g) => g.id === id);
    },
    async groupPhones(id) {
      return phones(members.filter((m) => m.groupId === id));
    },
    async allGroupPhones() {
      return phones(members);
    },
    async parcelPhones(ids) {
      return parcels.filter((p) => ids.includes(p.parcelId));
    },
    async insertMany(list) {
      for (const r of list) rows.push({ ...r, id: next++, groupName: groups.find((g) => g.id === r.groupId)?.name ?? '' });
    },
  };
}

export const SMS_SEED: MemorySmsSeed = {
  groups: [{ id: 1, name: 'ROUTE 1' }],
  members: [
    { groupId: 1, customerId: 1, phone: '9825012345' },
    { groupId: 1, customerId: 2, phone: '9898123456' },
    { groupId: 1, customerId: 3, phone: '' },
    { groupId: 2, customerId: 2, phone: '9898123456' },
  ],
  parcels: [{ parcelId: 5, fromPhone: '9000000001', toPhone: '9000000002' }],
};
