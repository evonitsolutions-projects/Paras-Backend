import type { ServiceContext } from '../../container.js';
import type { DashboardCounts, ExpiryRow } from './dashboard.types.js';

export interface DashboardService {
  counts(): Promise<DashboardCounts>;
  expiry(): Promise<ExpiryRow[]>;
}

export function createDashboardService(ctx: ServiceContext): DashboardService {
  const repo = ctx.repos.dashboard;
  return { counts: () => repo.counts(), expiry: () => repo.expiry() };
}
