import type { ServiceContext } from '../../container.js';
import { NotFoundError } from '../../core/errors.js';
import type { Member, MemberInput } from './members.types.js';

export interface MembersService {
  list(): Promise<Member[]>;
  get(id: number): Promise<Member>;
  create(input: MemberInput): Promise<Member>;
  update(id: number, input: MemberInput): Promise<Member>;
  remove(id: number): Promise<void>;
}

export function createMembersService(ctx: ServiceContext): MembersService {
  const repo = ctx.repos.members;
  const get = async (id: number): Promise<Member> => {
    const m = await repo.findById(id);
    if (!m) throw new NotFoundError('Member not found');
    return m;
  };
  return {
    list: () => repo.list(),
    get,
    async create(input) {
      return get(await repo.create(input));
    },
    async update(id, input) {
      if (!(await repo.update(id, input))) throw new NotFoundError('Member not found');
      return get(id);
    },
    async remove(id) {
      if (!(await repo.remove(id))) throw new NotFoundError('Member not found');
      await ctx.repos.groups.dropCustomer(id);
    },
  };
}
