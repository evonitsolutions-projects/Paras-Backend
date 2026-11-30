import { describe, expect, it } from 'vitest';
import { createPagination, pageResult } from '../../src/core/pagination.js';

const pagination = createPagination({
  columns: { id: 'p.parcel_id', date: 'p.date', consignor: 'p.consignor_name' },
  defaultSort: 'id',
  defaultDir: 'desc',
  defaultLimit: 25,
  maxLimit: 100,
});

describe('createPagination', () => {
  it('applies defaults', () => {
    const q = pagination.schema.parse({});
    expect(q).toEqual({ page: 1, limit: 25, sort: 'id', dir: 'desc' });
    expect(pagination.toSql(q)).toEqual({ limit: 25, offset: 0, orderBy: 'p.parcel_id DESC' });
  });

  it('coerces query strings and computes offset', () => {
    const q = pagination.schema.parse({ page: '3', limit: '10', sort: 'date', dir: 'asc' });
    expect(pagination.toSql(q)).toEqual({ limit: 10, offset: 20, orderBy: 'p.date ASC' });
  });

  it('rejects unknown sort columns (no SQL injection through ORDER BY)', () => {
    expect(pagination.schema.safeParse({ sort: 'parcel_id; DROP TABLE parcel' }).success).toBe(false);
    expect(pagination.schema.safeParse({ dir: 'sideways' }).success).toBe(false);
  });

  it('caps the limit', () => {
    expect(pagination.schema.safeParse({ limit: '1000' }).success).toBe(false);
    expect(pagination.schema.safeParse({ page: '0' }).success).toBe(false);
  });

  it('pageResult wraps rows', () => {
    expect(pageResult([{ id: 1 }], 41, { page: 2, limit: 20 })).toEqual({ rows: [{ id: 1 }], total: 41, page: 2, limit: 20 });
  });
});
