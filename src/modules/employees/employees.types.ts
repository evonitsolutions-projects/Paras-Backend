import type { EmployeeRole } from '../../core/roles.js';

export type EmployeeDocKey = 'pan' | 'licence';
export const EMPLOYEE_DOC_KEYS: readonly EmployeeDocKey[] = ['pan', 'licence'];

/** API shape of an `employee` row (mirrors frontend src/types/hr.ts). The legacy `password` column is never exposed. */
export interface Employee {
  id: number;
  fname: string;
  lname: string;
  address: string;
  email: string;
  dob: string;
  contactNumber: string;
  joinDate: string;
  monthlySalary: number;
  departmentId: number;
  positionId: number;
  /** Stored file names inside UPLOAD_DIR/employees ('' = none). */
  pan: string;
  licence: string;
  username: string;
  /** App login from `emp_password`; null when the employee has none. The password is never exposed. */
  login: { username: string; role: EmployeeRole } | null;
  departmentName: string;
  positionName: string;
}

export type EmployeeFields = Omit<Employee, 'id' | 'pan' | 'licence' | 'username' | 'login' | 'departmentName' | 'positionName'>;

/** Login to write with an employee. null = remove it; a missing passwordHash keeps the stored one. */
export type LoginWrite = { username: string; role: EmployeeRole; passwordHash?: string } | null;
export type EmployeeDocs = Record<EmployeeDocKey, string>;
export type UploadedEmployeeDocs = Partial<EmployeeDocs>;

export interface EmployeeFilter {
  from?: string | undefined;
  to?: string | undefined;
}
