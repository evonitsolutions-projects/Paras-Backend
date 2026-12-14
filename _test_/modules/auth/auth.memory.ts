import type { AdminRepository } from '../../../src/modules/auth/auth.repository.js';
import type { AdminRecord } from '../../../src/modules/auth/auth.types.js';

/** Hand-written in-memory AdminRepository (mirrors the `emp_password` table). `role` defaults to 'admin' like the column. */
export function createMemoryAdminRepository(
  seed: Array<Omit<AdminRecord, 'role'> & { role?: string }> = [],
): AdminRepository & { rows: AdminRecord[] } {
  const rows: AdminRecord[] = seed.map((r) => ({ ...r, role: r.role ?? 'admin' }));
  return {
    rows,
    async findByUsername(username) {
      const row = rows.find((r) => r.username === username);
      return row ? { ...row } : null;
    },
    async findById(id) {
      const row = rows.find((r) => r.id === id);
      return row ? { ...row } : null;
    },
    async updatePassword(id, passwordHash) {
      const row = rows.find((r) => r.id === id);
      if (row) row.password = passwordHash;
    },
  };
}
