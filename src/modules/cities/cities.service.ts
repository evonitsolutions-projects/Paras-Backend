import type { ServiceContext } from '../../container.js';
import { ConflictError, NotFoundError } from '../../core/errors.js';
import type { City, CityInput } from './cities.types.js';

export interface CitiesService {
  list(): Promise<City[]>;
  create(input: CityInput): Promise<City>;
  update(id: number, input: CityInput): Promise<City>;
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
    list: () => repo.list(),
    async create(input) {
      await assertUnique(input.name);
      return { id: await repo.create(input), name: input.name };
    },
    async update(id, input) {
      await assertUnique(input.name, id);
      if (!(await repo.update(id, input))) throw new NotFoundError('Place not found');
      return { id, name: input.name };
    },
    async remove(id) {
      if (!(await repo.remove(id))) throw new NotFoundError('Place not found');
    },
  };
}
