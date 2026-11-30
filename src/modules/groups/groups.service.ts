import type { ServiceContext } from '../../container.js';
import { NotFoundError, ValidationError } from '../../core/errors.js';
import type { Group, GroupInput } from './groups.types.js';

export interface GroupsService {
  list(): Promise<Group[]>;
  get(id: number): Promise<Group>;
  create(input: GroupInput): Promise<Group>;
  update(id: number, input: GroupInput): Promise<Group>;
  remove(id: number): Promise<void>;
  memberIds(groupId: number): Promise<number[]>;
  addMembers(groupId: number, customerIds: number[]): Promise<{ added: number }>;
  removeMember(groupId: number, customerId: number): Promise<void>;
}

function todayYmd(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

export function createGroupsService(ctx: ServiceContext): GroupsService {
  const repo = ctx.repos.groups;
  const get = async (id: number): Promise<Group> => {
    const g = await repo.findById(id);
    if (!g) throw new NotFoundError('Group not found');
    return g;
  };
  return {
    list: () => repo.list(),
    get,
    async create(input) {
      return get(await repo.create(input, todayYmd()));
    },
    async update(id, input) {
      if (!(await repo.update(id, input))) throw new NotFoundError('Group not found');
      return get(id);
    },
    async remove(id) {
      if (!(await repo.remove(id))) throw new NotFoundError('Group not found');
    },
    async memberIds(groupId) {
      await get(groupId);
      return repo.memberIds(groupId);
    },
    async addMembers(groupId, customerIds) {
      await get(groupId);
      const unique = [...new Set(customerIds)];
      const missing: number[] = [];
      for (const id of unique) if (!(await ctx.repos.members.findById(id))) missing.push(id);
      if (missing.length) {
        throw new ValidationError(`Unknown customer id(s): ${missing.join(', ')}`, [{ path: 'body.customerIds', message: `Unknown: ${missing.join(', ')}` }]);
      }
      return { added: await repo.addMembers(groupId, unique) };
    },
    async removeMember(groupId, customerId) {
      await get(groupId);
      if (!(await repo.removeMember(groupId, customerId))) throw new NotFoundError('Customer is not in this group');
    },
  };
}
