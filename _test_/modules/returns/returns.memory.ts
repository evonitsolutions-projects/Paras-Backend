import type { ReturnsRepository } from '../../../src/modules/returns/returns.repository.js';
import type { ReturnedParcel } from '../../../src/modules/returns/returns.types.js';

/** In-memory returns list over rows the test seeds directly. */
export function createMemoryReturnsRepository(rows: ReturnedParcel[] = []): ReturnsRepository & { rows: ReturnedParcel[] } {
  return {
    rows,
    async list(q) {
      const all = rows
        .filter((r) => (!q.from || r.returnedAt.slice(0, 10) >= q.from) && (!q.to || r.returnedAt.slice(0, 10) <= q.to))
        .filter((r) => (q.driverId === undefined || r.driverId === q.driverId) && (!q.reason || r.reason === q.reason))
        .filter((r) => !q.parcelIds || q.parcelIds.includes(r.parcelId))
        .sort((a, b) => b.id - a.id);
      return { rows: all.slice((q.page - 1) * q.limit, q.page * q.limit), total: all.length };
    },
    async drivers() {
      return [...new Map(rows.map((r) => [r.driverId, { id: r.driverId, name: r.driverName }])).values()];
    },
  };
}
