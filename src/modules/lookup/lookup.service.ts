import type { ServiceContext } from '../../container.js';
import type { LookupOption } from './lookup.types.js';

export const LOOKUP_LIMIT = 20;

export interface LookupService {
  customers(q: string): Promise<LookupOption[]>;
  cities(q: string): Promise<LookupOption[]>;
  materials(q: string): Promise<LookupOption[]>;
  vehicleTypes(q: string): Promise<LookupOption[]>;
}

export function createLookupService(ctx: ServiceContext): LookupService {
  const repo = ctx.repos.lookup;
  const clean = (q: string) => q.trim();
  return {
    customers: (q) => repo.customers(clean(q), LOOKUP_LIMIT),
    cities: (q) => repo.cities(clean(q), LOOKUP_LIMIT),
    materials: (q) => repo.materials(clean(q), LOOKUP_LIMIT),
    vehicleTypes: (q) => repo.vehicleTypes(clean(q), LOOKUP_LIMIT),
  };
}
