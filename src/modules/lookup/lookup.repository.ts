import type { Db } from '../../core/db.js';
import type { LookupOption } from './lookup.types.js';

export interface LookupRepository {
  customers(q: string, limit: number): Promise<LookupOption[]>;
  cities(q: string, limit: number): Promise<LookupOption[]>;
  materials(q: string, limit: number): Promise<LookupOption[]>;
  vehicleTypes(q: string, limit: number): Promise<LookupOption[]>;
}

/** Escapes LIKE wildcards so user input matches literally. */
export const likePattern = (q: string): string => `%${q.replace(/[\\%_]/g, '\\$&')}%`;

interface Row { value: number; label: string }

export function createMySqlLookupRepository(db: Db): LookupRepository {
  return {
    customers: (q, limit) =>
      db.query<Row>(
        'SELECT id AS value, cust_name AS label FROM add_customer WHERE cust_name LIKE ? OR cust_phone LIKE ? OR cust_phone1 LIKE ? ORDER BY cust_name LIMIT ?',
        [likePattern(q), likePattern(q), likePattern(q), limit],
      ),
    cities: (q, limit) =>
      db.query<Row>('SELECT id AS value, city_name AS label FROM city WHERE is_active = 1 AND city_name LIKE ? ORDER BY city_name LIMIT ?', [likePattern(q), limit]),
    materials: (q, limit) =>
      db.query<Row>('SELECT id AS value, material_name AS label FROM add_material WHERE material_name LIKE ? ORDER BY material_name LIMIT ?', [likePattern(q), limit]),
    vehicleTypes: (q, limit) =>
      db.query<Row>('SELECT id AS value, vehical AS label FROM vehicles WHERE vehical LIKE ? ORDER BY vehical LIMIT ?', [likePattern(q), limit]),
  };
}
