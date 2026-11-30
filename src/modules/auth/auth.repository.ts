import type { Db } from '../../core/db.js';
import type { AdminRecord } from './auth.types.js';

export interface AdminRepository {
  findByEmail(email: string): Promise<AdminRecord | null>;
  findById(id: number): Promise<AdminRecord | null>;
  updatePassword(id: number, passwordHash: string): Promise<void>;
}

interface AdminRow {
  id: number;
  email: string;
  password: string;
}

const toRecord = (r: AdminRow): AdminRecord => ({ id: Number(r.id), email: r.email, password: r.password });

export function createMySqlAdminRepository(db: Db): AdminRepository {
  return {
    async findByEmail(email) {
      const rows = await db.query<AdminRow>('SELECT id, email, password FROM admin WHERE email = ? LIMIT 1', [email]);
      return rows[0] ? toRecord(rows[0]) : null;
    },
    async findById(id) {
      const rows = await db.query<AdminRow>('SELECT id, email, password FROM admin WHERE id = ? LIMIT 1', [id]);
      return rows[0] ? toRecord(rows[0]) : null;
    },
    async updatePassword(id, passwordHash) {
      await db.exec('UPDATE admin SET password = ? WHERE id = ?', [passwordHash, id]);
    },
  };
}
