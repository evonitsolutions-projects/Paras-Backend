import type { ServiceContext } from '../../container.js';
import { NotFoundError } from '../../core/errors.js';
import type { Material, MaterialInput } from './materials.types.js';

export interface MaterialsService {
  list(): Promise<Material[]>;
  create(input: MaterialInput): Promise<Material>;
  remove(id: number): Promise<void>;
}

export function createMaterialsService(ctx: ServiceContext): MaterialsService {
  const repo = ctx.repos.materials;
  return {
    list: () => repo.list(),
    async create(input) {
      return { id: await repo.create(input), name: input.name };
    },
    async remove(id) {
      if (!(await repo.remove(id))) throw new NotFoundError('Material not found');
    },
  };
}
