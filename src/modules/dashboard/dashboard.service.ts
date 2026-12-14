import type { ServiceContext } from '../../container.js';
import { localYmd } from '../../core/dates.js';
import type { DashboardCounts, ExpiryRow, TodaySummary } from './dashboard.types.js';

export interface DashboardService {
  counts(): Promise<DashboardCounts>;
  expiry(): Promise<ExpiryRow[]>;
  /** Mobile home: trips and LRs assigned today (server-local date, see core/dates.ts) and LRs still waiting. */
  today(): Promise<TodaySummary>;
}

export function createDashboardService(ctx: ServiceContext, now: () => Date = () => new Date()): DashboardService {
  const repo = ctx.repos.dashboard;
  return {
    counts: () => repo.counts(),
    expiry: () => repo.expiry(),
    async today() {
      const date = localYmd(now());
      return { date, ...(await repo.today(date)) };
    },
  };
}
