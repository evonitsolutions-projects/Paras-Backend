import type { AuthUser } from '../../core/auth.js';
import { withStamps } from '../audit/audit.service.js';
import type { Stamp } from '../audit/audit.types.js';
import type { ServiceContext } from '../../container.js';
import { NotFoundError } from '../../core/errors.js';
import type { Material, MaterialInput } from './materials.types.js';

export interface MaterialsService {
  list(): Promise<(Material & Stamp)[]>;
  /** `actor`: a manager's changes are written to the audit log (who added, who changed last). */
  create(input: MaterialInput, actor?: AuthUser): Promise<Material>;
  update(id: number, input: MaterialInput, actor?: AuthUser): Promise<Material>;
  remove(id: number): Promise<void>;
}

export function createMaterialsService(ctx: ServiceContext): MaterialsService {
  const repo = ctx.repos.materials;
  return {
    async list() { return withStamps(ctx.repos.audit, 'material', await repo.list()); },
    async create(input, actor) {
      const material = { id: await repo.create(input), name: input.name };
      if (actor?.role === 'manager') await ctx.repos.audit.insert({ actor, action: 'create', entity: 'material', entityId: material.id, summary: `Added material ${material.name}`, after: material });
      return material;
    },
    async update(id, input, actor) {
      const before = (await repo.list()).find((m) => m.id === id);
      if (!before || !(await repo.update(id, input))) throw new NotFoundError('Material not found');
      const material = { id, name: input.name };
      if (actor?.role === 'manager') await ctx.repos.audit.insert({ actor, action: 'update', entity: 'material', entityId: id, summary: `Changed material ${before.name} to ${material.name}`, before, after: material });
      return material;
    },
    async remove(id) {
      if (!(await repo.remove(id))) throw new NotFoundError('Material not found');
    },
  };
}
