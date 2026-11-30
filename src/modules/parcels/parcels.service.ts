import type { ServiceContext } from '../../container.js';
import { NotFoundError } from '../../core/errors.js';
import { pageResult, type Page } from '../../core/pagination.js';
import { calcAmtPending, calcParcelTotal } from './parcels.calc.js';
import type { Parcel, ParcelInput, ParcelListQuery, ParcelWrite } from './parcels.types.js';

export interface ParcelsService {
  list(q: ParcelListQuery): Promise<Page<Parcel>>;
  get(id: number): Promise<Parcel>;
  create(input: ParcelInput): Promise<Parcel>;
  update(id: number, input: ParcelInput): Promise<Parcel>;
  remove(id: number): Promise<void>;
}

/** The server is the source of truth for total and pending (the client's values are never read). */
function withAmounts(input: ParcelInput): ParcelWrite {
  const total = calcParcelTotal(input);
  return { ...input, total, amtPending: calcAmtPending(total, input.amtPaid) };
}

export function createParcelsService(ctx: ServiceContext): ParcelsService {
  const repo = ctx.repos.parcels;
  const notFound = () => new NotFoundError('Parcel not found');

  async function get(id: number): Promise<Parcel> {
    const p = await repo.findById(id);
    if (!p) throw notFound();
    return p;
  }

  return {
    async list(q) {
      const { rows, total } = await repo.list(q);
      return pageResult(rows, total, q);
    },
    get,
    async create(input) {
      const id = await repo.insert(withAmounts(input));
      return get(id);
    },
    async update(id, input) {
      await get(id);
      await repo.update(id, withAmounts(input));
      return get(id);
    },
    async remove(id) {
      if (!(await repo.remove(id))) throw notFound();
    },
  };
}
