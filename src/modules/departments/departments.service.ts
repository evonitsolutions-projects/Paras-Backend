import type { ServiceContext } from '../../container.js';
import { NotFoundError } from '../../core/errors.js';
import type { Department, DepartmentInput } from './departments.types.js';

export interface DepartmentsService {
  list(): Promise<Department[]>;
  create(input: DepartmentInput): Promise<Department>;
  update(id: number, input: DepartmentInput): Promise<Department>;
  remove(id: number): Promise<void>;
}

export function createDepartmentsService(ctx: ServiceContext): DepartmentsService {
  const repo = ctx.repos.departments;
  return {
    list: () => repo.list(),
    async create(input) {
      return { id: await repo.create(input), name: input.name };
    },
    async update(id, input) {
      if (!(await repo.update(id, input))) throw new NotFoundError('Department not found');
      return { id, name: input.name };
    },
    async remove(id) {
      if (!(await repo.remove(id))) throw new NotFoundError('Department not found');
    },
  };
}
