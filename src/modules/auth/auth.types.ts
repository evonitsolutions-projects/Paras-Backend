import type { Role } from '../../core/roles.js';

/**
 * Row of the `emp_password` table (the legacy `admin` table, renamed by migrations/004). `password` is a bcrypt hash (or legacy plaintext until upgraded).
 * `role` is the raw `emp_password.role` value; the service rejects values it does not know.
 */
export interface AdminRecord {
  id: number;
  username: string;
  password: string;
  role: string;
}

/** What the API exposes about the logged-in user (never the password). */
export interface PublicUser {
  id: number;
  email: string;
  /** Same as `email` (kept for existing clients); the login name, which need not be an email address. */
  username: string;
  role: Role;
}
