import type { Db } from '../../core/db.js';
import type { Material, MaterialInput } from './materials.types.js';

export interface MaterialsRepository {
  list(): Promise<Material[]>;
  create(input: MaterialInput): Promise<number>;
  remove(id: number): Promise<boolean>;
}

export function createMySqlMaterialsRepository(db: Db): MaterialsRepository {
  return {
    async list() {
      const rows = await db.query<{ id: number; material_name: string }>('SELECT id, material_name FROM add_material ORDER BY id DESC');
      return rows.map((r) => ({ id: r.id, name: r.material_name }));
    },
    async create(i) {
      return (await db.exec('INSERT INTO add_material (material_name) VALUES (?)', [i.name])).insertId;
    },
    async remove(id) {
      return (await db.exec('DELETE FROM add_material WHERE id = ?', [id])).affectedRows > 0;
    },
  };
}
