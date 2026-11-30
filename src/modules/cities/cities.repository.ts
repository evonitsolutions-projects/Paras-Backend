import type { Db } from '../../core/db.js';
import type { City, CityInput } from './cities.types.js';

export interface CitiesRepository {
  list(): Promise<City[]>;
  findByName(name: string): Promise<City | null>;
  create(input: CityInput): Promise<number>;
  update(id: number, input: CityInput): Promise<boolean>;
  remove(id: number): Promise<boolean>;
}

interface Row { id: number; city_name: string }
const toDto = (r: Row): City => ({ id: r.id, name: r.city_name });

export function createMySqlCitiesRepository(db: Db): CitiesRepository {
  return {
    async list() {
      return (await db.query<Row>('SELECT id, city_name FROM city WHERE is_active = 1 ORDER BY city_name')).map(toDto);
    },
    async findByName(name) {
      // utf8mb4_general_ci: the comparison is case-insensitive.
      const rows = await db.query<Row>('SELECT id, city_name FROM city WHERE city_name = ? LIMIT 1', [name]);
      return rows[0] ? toDto(rows[0]) : null;
    },
    async create(i) {
      return (await db.exec('INSERT INTO city (city_name, is_active) VALUES (?, 1)', [i.name])).insertId;
    },
    async update(id, i) {
      return (await db.exec('UPDATE city SET city_name = ? WHERE id = ?', [i.name, id])).affectedRows > 0;
    },
    async remove(id) {
      return (await db.exec('DELETE FROM city WHERE id = ?', [id])).affectedRows > 0;
    },
  };
}
