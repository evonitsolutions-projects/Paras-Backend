import { toDbNumber, toNumber } from '../../core/convert.js';
import { ConflictError } from '../../core/errors.js';
import type { Db } from '../../core/db.js';
import type { Position, PositionInput } from './positions.types.js';

export interface PositionsRepository {
  list(): Promise<Position[]>;
  create(input: PositionInput): Promise<number>;
  update(id: number, input: PositionInput): Promise<boolean>;
  remove(id: number): Promise<boolean>;
}

interface Row { position_id: number; position_name: string; per_day_salary: string }

export function createMySqlPositionsRepository(db: Db): PositionsRepository {
  return {
    async list() {
      const rows = await db.query<Row>('SELECT position_id, position_name, per_day_salary FROM `position` ORDER BY position_id DESC');
      return rows.map((r) => ({ id: r.position_id, name: r.position_name, perDaySalary: toNumber(r.per_day_salary) }));
    },
    async create(i) {
      return (await db.exec('INSERT INTO `position` (position_name, per_day_salary) VALUES (?, ?)', [i.name, toDbNumber(i.perDaySalary)])).insertId;
    },
    async update(id, i) {
      return (await db.exec('UPDATE `position` SET position_name = ?, per_day_salary = ? WHERE position_id = ?', [i.name, toDbNumber(i.perDaySalary), id])).affectedRows > 0;
    },
    async remove(id) {
      try {
        return (await db.exec('DELETE FROM `position` WHERE position_id = ?', [id])).affectedRows > 0;
      } catch (err) {
        if ((err as { code?: string }).code === 'ER_ROW_IS_REFERENCED_2') throw new ConflictError('Position is in use by employees');
        throw err;
      }
    },
  };
}
