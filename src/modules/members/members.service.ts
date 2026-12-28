import type { AuthUser } from '../../core/auth.js';
import { withStamps } from '../audit/audit.service.js';
import type { Stamp } from '../audit/audit.types.js';
import type { ServiceContext } from '../../container.js';
import { NotFoundError } from '../../core/errors.js';
import type { Member, MemberInput } from './members.types.js';

export interface MembersService {
  list(): Promise<(Member & Stamp)[]>;
  get(id: number): Promise<Member>;
  /** `actor`: a manager's changes are written to the audit log (who added, who changed last). */
  create(input: MemberInput, actor?: AuthUser): Promise<Member>;
  update(id: number, input: MemberInput, actor?: AuthUser): Promise<Member>;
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
    async list() { return withStamps(ctx.repos.audit, 'member', await repo.list()); },
    get,
    async create(input, actor) {
      const member = await get(await repo.create(input));
      if (actor?.role === 'manager') await ctx.repos.audit.insert({ actor, action: 'create', entity: 'member', entityId: member.id, summary: `Added customer ${member.name}`, after: member });
      return member;
    },
    async update(id, input, actor) {
      const before = await get(id);
      if (!(await repo.update(id, input))) throw new NotFoundError('Member not found');
      const after = await get(id);
      if (actor?.role === 'manager') await ctx.repos.audit.insert({ actor, action: 'update', entity: 'member', entityId: id, summary: `Changed customer ${after.name}`, before, after });
      return after;
    },
    async remove(id) {
      if (!(await repo.remove(id))) throw new NotFoundError('Member not found');
      await ctx.repos.groups.dropCustomer(id);
    },
  };
}
