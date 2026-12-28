import type { ServiceContext } from '../../container.js';
import type { AuthUser } from '../../core/auth.js';
import { NotFoundError } from '../../core/errors.js';
import { withStamps } from '../audit/audit.service.js';
import type { Stamp } from '../audit/audit.types.js';
import { pageResult, type Page } from '../../core/pagination.js';
import { calcAmtPending, calcParcelTotal } from './parcels.calc.js';
import type { Parcel, ParcelInput, ParcelListQuery, ParcelWrite } from './parcels.types.js';

/**
 * `actor` is the logged-in user. A manager's list shows their own parcels unless `scope=all`; they may open and print
 * any parcel, but only change or delete their own (anything else is a 404), and every change is written to the audit log.
 * Omit it (or pass an admin) for unrestricted, unlogged access.
 */
export interface ParcelsService {
  /** For a manager each row also says who entered it and whether it is theirs (`mine`: only those they may change). */
  list(q: ParcelListQuery, actor?: AuthUser): Promise<Page<Parcel & Partial<Stamp> & { mine?: boolean }>>;
  get(id: number, actor?: AuthUser): Promise<Parcel>;
  create(input: ParcelInput, actor?: AuthUser): Promise<Parcel>;
  update(id: number, input: ParcelInput, actor?: AuthUser): Promise<Parcel>;
  remove(id: number, actor?: AuthUser): Promise<void>;
}

/** The server is the source of truth for total and pending (the client's values are never read). */
function withAmounts(input: ParcelInput): ParcelWrite {
  const total = calcParcelTotal(input);
  return { ...input, total, amtPending: calcAmtPending(total, input.amtPaid) };
}

export function createParcelsService(ctx: ServiceContext): ParcelsService {
  const repo = ctx.repos.parcels;
  const audit = ctx.repos.audit;
  const notFound = () => new NotFoundError('Parcel not found');
  const isManager = (a?: AuthUser): a is AuthUser => a?.role === 'manager';

  async function get(id: number, actor?: AuthUser, own = false): Promise<Parcel> {
    if (own && isManager(actor) && !(await audit.createdIds('parcel', actor.id)).includes(id)) throw notFound();
    const p = await repo.findById(id);
    if (!p) throw notFound();
    return p;
  }

  const lr = (p: Parcel) => `LR ${p.id} ${p.consignorName} to ${p.consigneeName} (${p.toCity})`;

  return {
    async list(q, actor) {
      if (!isManager(actor)) {
        const { rows, total } = await repo.list(q);
        return pageResult(rows, total, q);
      }
      const own = await audit.createdIds('parcel', actor.id);
      const { rows, total } = await repo.list(q.scope === 'all' ? q : { ...q, ids: own });
      const mine = new Set(own);
      const stamped = await withStamps(audit, 'parcel', rows);
      return pageResult(stamped.map((r) => ({ ...r, mine: mine.has(r.id) })), total, q);
    },
    get: (id, actor) => get(id, actor),
    async create(input, actor) {
      const id = await repo.insert(withAmounts(input));
      const parcel = await get(id);
      if (isManager(actor)) await audit.insert({ actor, action: 'create', entity: 'parcel', entityId: id, summary: `Added ${lr(parcel)}`, after: parcel });
      return parcel;
    },
    async update(id, input, actor) {
      const before = await get(id, actor, true);
      await repo.update(id, withAmounts(input));
      const after = await get(id);
      if (isManager(actor)) await audit.insert({ actor, action: 'update', entity: 'parcel', entityId: id, summary: `Changed ${lr(after)}`, before, after });
      return after;
    },
    async remove(id, actor) {
      const before = await get(id, actor, true);
      if (!(await repo.remove(id))) throw notFound();
      if (isManager(actor)) await audit.insert({ actor, action: 'delete', entity: 'parcel', entityId: id, summary: `Deleted ${lr(before)}`, before });
    },
  };
}
