import type { DashboardRepository } from '../../../src/modules/dashboard/dashboard.repository.js';
import type { DashboardCounts, ExpiryRow } from '../../../src/modules/dashboard/dashboard.types.js';

export function createMemoryDashboardRepository(counts: DashboardCounts, expiry: ExpiryRow[] = []): DashboardRepository {
  return {
    async counts() { return { ...counts }; },
    async expiry() { return expiry.map((r) => ({ ...r })); },
  };
}
