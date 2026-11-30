import type { ServiceContext } from '../../container.js';
import { NotFoundError } from '../../core/errors.js';
import type { Position, PositionInput } from './positions.types.js';

export interface PositionsService {
  list(): Promise<Position[]>;
  create(input: PositionInput): Promise<Position>;
  update(id: number, input: PositionInput): Promise<Position>;
  remove(id: number): Promise<void>;
}

export function createPositionsService(ctx: ServiceContext): PositionsService {
  const repo = ctx.repos.positions;
  return {
    list: () => repo.list(),
    async create(input) {
      return { id: await repo.create(input), ...input };
    },
    async update(id, input) {
      if (!(await repo.update(id, input))) throw new NotFoundError('Position not found');
      return { id, ...input };
    },
    async remove(id) {
      if (!(await repo.remove(id))) throw new NotFoundError('Position not found');
    },
  };
}
