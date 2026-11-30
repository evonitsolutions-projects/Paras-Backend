import { z } from 'zod';

export type SortDir = 'asc' | 'desc';

export interface PageQuery<K extends string = string> {
  page: number;
  limit: number;
  sort: K;
  dir: SortDir;
}

export interface Page<T> {
  rows: T[];
  total: number;
  page: number;
  limit: number;
}

export interface PaginationConfig<K extends string> {
  /** Allow-list: API sort key -> trusted SQL column expression. Only these ever reach ORDER BY. */
  columns: Record<K, string>;
  defaultSort: NoInfer<K>;
  defaultDir?: SortDir;
  defaultLimit?: number;
  maxLimit?: number;
}

/**
 * Server-side paging with an allow-listed ORDER BY.
 *   const pg = createPagination({ columns: { id: 'parcel_id', date: 'date' }, defaultSort: 'id' });
 *   validate({ query: pg.schema.extend({ search: z.string().optional() }) })
 *   const { limit, offset, orderBy } = pg.toSql(q);  // `... ORDER BY ${orderBy} LIMIT ? OFFSET ?`, [limit, offset]
 */
export function createPagination<K extends string>(cfg: PaginationConfig<K>) {
  const keys = Object.keys(cfg.columns) as [K, ...K[]];
  const maxLimit = cfg.maxLimit ?? 100;
  const schema = z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(maxLimit).default(cfg.defaultLimit ?? 25),
    sort: z.enum(keys).default(cfg.defaultSort as K & string),
    dir: z.enum(['asc', 'desc']).default(cfg.defaultDir ?? 'asc'),
  });
  const toSql = (q: PageQuery<K>) => ({
    limit: q.limit,
    offset: (q.page - 1) * q.limit,
    orderBy: `${cfg.columns[q.sort]} ${q.dir === 'desc' ? 'DESC' : 'ASC'}`,
  });
  return { schema, toSql };
}

export function pageResult<T>(rows: T[], total: number, q: { page: number; limit: number }): Page<T> {
  return { rows, total, page: q.page, limit: q.limit };
}
