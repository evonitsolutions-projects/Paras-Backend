import type { AdminRepository } from '../../../src/modules/auth/auth.repository.js';
import type { AdminRecord } from '../../../src/modules/auth/auth.types.js';

/** Hand-written in-memory AdminRepository (mirrors the `admin` table). */
export function createMemoryAdminRepository(seed: AdminRecord[] = []): AdminRepository & { rows: AdminRecord[] } {
  const rows = seed.map((r) => ({ ...r }));
  return {
    rows,
    async findByEmail(email) {
      const row = rows.find((r) => r.email === email);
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
