import { ConflictError } from '../../core/errors.js';
import type { Db } from '../../core/db.js';
import type { Department, DepartmentInput } from './departments.types.js';

export interface DepartmentsRepository {
  list(): Promise<Department[]>;
  create(input: DepartmentInput): Promise<number>;
  update(id: number, input: DepartmentInput): Promise<boolean>;
  remove(id: number): Promise<boolean>;
}

interface Row { dept_id: number; dept_name: string }

export function createMySqlDepartmentsRepository(db: Db): DepartmentsRepository {
  return {
    async list() {
      const rows = await db.query<Row>('SELECT dept_id, dept_name FROM department ORDER BY dept_id DESC');
      return rows.map((r) => ({ id: r.dept_id, name: r.dept_name }));
    },
    async create(i) {
      return (await db.exec('INSERT INTO department (dept_name) VALUES (?)', [i.name])).insertId;
    },
    async update(id, i) {
      return (await db.exec('UPDATE department SET dept_name = ? WHERE dept_id = ?', [i.name, id])).affectedRows > 0;
    },
    async remove(id) {
      try {
        return (await db.exec('DELETE FROM department WHERE dept_id = ?', [id])).affectedRows > 0;
      } catch (err) {
        // Employees still reference it (FK): PHP silently ignored the error; we report it.
        if ((err as { code?: string }).code === 'ER_ROW_IS_REFERENCED_2') throw new ConflictError('Department is in use by employees');
        throw err;
      }
    },
  };
}
