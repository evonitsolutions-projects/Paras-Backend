import type { DashboardRepository } from '../../../src/modules/dashboard/dashboard.repository.js';
import type { DashboardCounts, ExpiryRow } from '../../../src/modules/dashboard/dashboard.types.js';
import { createMemoryDb, type MemoryDb } from '../parcels/parcels.memory.js';

/**
 * `db` is the shared in-memory parcels/tripsheets store, so `today(date)` sees what the tripsheets memory
 * repository assigned (same rules as the SQL: distinct vehicles / rows with assigned_date = date; parcel_status 1).
 */
export function createMemoryDashboardRepository(
  counts: DashboardCounts = { parcels: 0, staff: 0, vehicles: 0, customers: 0 },
  expiry: ExpiryRow[] = [],
  db: MemoryDb = createMemoryDb(),
): DashboardRepository & { db: MemoryDb } {
  return {
    db,
    async counts() { return { ...counts }; },
    async expiry() { return expiry.map((r) => ({ ...r })); },
    async today(date) {
      const rows = db.trips.filter((t) => t.assignedDate === date);
      return {
        tripsToday: new Set(rows.map((t) => t.vehicleId)).size,
        lrLoaded: rows.length,
        lrWaiting: db.parcels.filter((p) => p.parcelStatus === 1).length,
      };
    },
  };
}
