import { z } from 'zod';

/**
 * User roles stored in `emp_password.role` (migrations 003 and 004) and carried in the JWT.
 *   admin          full access (web app); also the column default, so every pre-existing row is an admin
 *   trip_assigner  mobile app only: restricted to the routes in core/access.ts
 *   driver         driver app: its own parcels to deliver and cash / UPI collection (routes in core/access.ts)
  manager        web app: parcels and the Day Book report, only the parcels that manager entered; every change is logged
 * Single source of truth: add a role here, then decide its access in core/access.ts.
 */
export const ROLES = ['admin', 'trip_assigner', 'driver', 'manager'] as const;
export type Role = (typeof ROLES)[number];

/** Roles that belong to an employee (`emp_password.emp_id` set). Admins are not employees. */
export const EMPLOYEE_ROLES = ['trip_assigner', 'driver', 'manager'] as const;
export type EmployeeRole = (typeof EMPLOYEE_ROLES)[number];

export const DEFAULT_ROLE: Role = 'admin';

export const roleSchema = z.enum(ROLES);

export const isRole = (value: unknown): value is Role => typeof value === 'string' && (ROLES as readonly string[]).includes(value);
