import type { EmployeeRole } from '../../core/roles.js';

/**
 * Departments and positions are free text, so the app login role is read from the name: "DRIVER" gives a driver
 * login, anything like "Trip Sheet Assigner" gives an assigner login, "Manager" gives a manager login. The department wins over the position.
 * The web form applies the same rule (frontend src/features/employees/autoLogin.ts).
 */
export function loginRoleFor(departmentName: string, positionName: string): EmployeeRole | null {
  for (const name of [departmentName, positionName]) {
    if (/trip.*assign/i.test(name)) return 'trip_assigner';
    if (/driver/i.test(name)) return 'driver';
    if (/manager/i.test(name)) return 'manager';
  }
  return null;
}
