import type { Role } from '../../core/roles.js';

/**
 * Row of the legacy `admin` table. `password` is a bcrypt hash (or legacy plaintext until upgraded).
 * `role` is the raw `admin.role` value (migrations/003_admin_role.sql); the service rejects values it does not know.
 */
export interface AdminRecord {
  id: number;
  email: string;
  password: string;
  role: string;
}

/** What the API exposes about the logged-in user (never the password). */
export interface PublicUser {
  id: number;
  email: string;
  /** Same as email; the frontend AuthUser shape uses `username`. */
  username: string;
  role: Role;
}
