import { describe, expect, it } from 'vitest';
import { DEFAULT_ROLE, isRole, ROLES, roleSchema } from '../../src/core/roles.js';

describe('roles', () => {
  it('knows exactly admin, trip_assigner, driver and manager; admin is the default', () => {
    expect(ROLES).toEqual(['admin', 'trip_assigner', 'driver', 'manager']);
    expect(DEFAULT_ROLE).toBe('admin');
  });

  it('isRole / roleSchema accept only known values', () => {
    expect(isRole('admin')).toBe(true);
    expect(isRole('trip_assigner')).toBe(true);
    for (const v of ['Admin', 'trip-assigner', '', 'root', null, undefined, 1]) expect(isRole(v), String(v)).toBe(false);
    expect(roleSchema.parse('trip_assigner')).toBe('trip_assigner');
    expect(roleSchema.safeParse('root').success).toBe(false);
  });
});
