import { z } from 'zod';

/**
 * User roles stored in `admin.role` (migrations/003_admin_role.sql) and carried in the JWT.
 *   admin          full access (web app); also the column default, so every pre-existing row is an admin
 *   trip_assigner  mobile app only: restricted to the routes in core/access.ts
 * Single source of truth: add a role here, then decide its access in core/access.ts.
 */
export const ROLES = ['admin', 'trip_assigner'] as const;
export type Role = (typeof ROLES)[number];

export const DEFAULT_ROLE: Role = 'admin';

export const roleSchema = z.enum(ROLES);

export const isRole = (value: unknown): value is Role => typeof value === 'string' && (ROLES as readonly string[]).includes(value);
