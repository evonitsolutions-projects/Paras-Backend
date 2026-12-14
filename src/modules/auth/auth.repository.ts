import type { Db } from '../../core/db.js';
import type { AdminRecord } from './auth.types.js';

export interface AdminRepository {
  findByUsername(username: string): Promise<AdminRecord | null>;
  findById(id: number): Promise<AdminRecord | null>;
  updatePassword(id: number, passwordHash: string): Promise<void>;
}

interface AdminRow {
  id: number;
  username: string;
  password: string;
  role: string;
}

const toRecord = (r: AdminRow): AdminRecord => ({ id: Number(r.id), username: r.username, password: r.password, role: r.role });

/** Needs migrations/004_emp_password.sql. */
const COLUMNS = 'id, username, password, role';

export function createMySqlAdminRepository(db: Db): AdminRepository {
  return {
    async findByUsername(username) {
      const rows = await db.query<AdminRow>(`SELECT ${COLUMNS} FROM emp_password WHERE username = ? LIMIT 1`, [username]);
      return rows[0] ? toRecord(rows[0]) : null;
    },
    async findById(id) {
      const rows = await db.query<AdminRow>(`SELECT ${COLUMNS} FROM emp_password WHERE id = ? LIMIT 1`, [id]);
      return rows[0] ? toRecord(rows[0]) : null;
    },
    async updatePassword(id, passwordHash) {
      await db.exec('UPDATE emp_password SET password = ? WHERE id = ?', [passwordHash, id]);
    },
  };
}
