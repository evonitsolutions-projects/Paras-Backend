import type { AuthUser } from '../../core/auth.js';
import { withStamps } from '../audit/audit.service.js';
import type { Stamp } from '../audit/audit.types.js';
import type { ServiceContext } from '../../container.js';
import { ConflictError, NotFoundError } from '../../core/errors.js';
import type { City, CityInput } from './cities.types.js';

export interface CitiesService {
  list(): Promise<(City & Stamp)[]>;
  /** `actor`: a manager's changes are written to the audit log (who added, who changed last). */
  create(input: CityInput, actor?: AuthUser): Promise<City>;
  update(id: number, input: CityInput, actor?: AuthUser): Promise<City>;
  remove(id: number): Promise<void>;
}

export function createCitiesService(ctx: ServiceContext): CitiesService {
  const repo = ctx.repos.cities;
  /** Frontend rule: place names are unique (case-insensitive). */
  const assertUnique = async (name: string, selfId?: number) => {
    const dup = await repo.findByName(name);
    if (dup && dup.id !== selfId) throw new ConflictError('Place Already Exist');
  };
  return {
    async list() { return withStamps(ctx.repos.audit, 'city', await repo.list()); },
    async create(input, actor) {
      await assertUnique(input.name);
      const city = { id: await repo.create(input), name: input.name };
      if (actor?.role === 'manager') await ctx.repos.audit.insert({ actor, action: 'create', entity: 'city', entityId: city.id, summary: `Added place ${city.name}`, after: city });
      return city;
    },
    async update(id, input, actor) {
      await assertUnique(input.name, id);
      const before = (await repo.list()).find((c) => c.id === id);
      if (!before || !(await repo.update(id, input))) throw new NotFoundError('Place not found');
      const city = { id, name: input.name };
      if (actor?.role === 'manager') await ctx.repos.audit.insert({ actor, action: 'update', entity: 'city', entityId: id, summary: `Changed place ${before.name} to ${city.name}`, before, after: city });
      return city;
    },
    async remove(id) {
      if (!(await repo.remove(id))) throw new NotFoundError('Place not found');
    },
  };
}
