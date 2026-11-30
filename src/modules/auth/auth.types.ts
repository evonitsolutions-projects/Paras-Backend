/** Row of the legacy `admin` table. `password` is a bcrypt hash (or legacy plaintext until upgraded). */
export interface AdminRecord {
  id: number;
  email: string;
  password: string;
}

/** What the API exposes about the logged-in admin (never the password). */
export interface PublicUser {
  id: number;
  email: string;
  /** Same as email; the frontend AuthUser shape uses `username`. */
  username: string;
}
