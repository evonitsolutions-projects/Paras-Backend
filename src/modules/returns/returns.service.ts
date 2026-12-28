import type { ServiceContext } from '../../container.js';
import type { AuthUser } from '../../core/auth.js';
import { pageResult, type Page } from '../../core/pagination.js';
import type { ReturnDriverOption, ReturnedParcel, ReturnsListQuery } from './returns.types.js';

export interface ReturnsService {
  /** Admin sees every return; a manager sees only returns of the parcels they entered. */
  list(q: Omit<ReturnsListQuery, 'parcelIds'>, actor: AuthUser | undefined): Promise<Page<ReturnedParcel>>;
  drivers(): Promise<ReturnDriverOption[]>;
}

export function createReturnsService(ctx: ServiceContext): ReturnsService {
  const repo = ctx.repos.returns;
  const audit = ctx.repos.audit;
  return {
    async list(q, actor) {
      const parcelIds = actor?.role === 'manager' ? await audit.createdIds('parcel', actor.id) : undefined;
      const { rows, total } = await repo.list({ ...q, parcelIds });
      return pageResult(rows, total, q);
    },
    drivers: () => repo.drivers(),
  };
}
