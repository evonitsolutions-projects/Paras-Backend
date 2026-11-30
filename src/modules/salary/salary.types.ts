export interface SalaryRecord {
  id: number;
  employeeId: number;
  employeeName: string;
  from: string;
  to: string;
  total: number;
  givenDate: string;
  status: string;
}

/** Inputs of the salary formula plus employee info, read in one go. */
export interface SalaryFacts {
  employeeId: number;
  name: string;
  department: string;
  position: string;
  /** position.per_day_salary (NOT employee.monthly_salary). */
  perDay: number;
  present: number;
  absent: number;
  /** Number of attendance rows in the range (the PHP only shows a calculation when > 0). */
  attendanceRows: number;
  /** SUM of not-returned advances dated inside the range. */
  advance: number;
  /** A 'Paid' salary_details row exists with given_date inside the range. */
  paid: boolean;
}

export interface SalaryPreview {
  employeeId: number;
  name: string;
  department: string;
  position: string;
  from: string;
  to: string;
  status: 'Paid' | 'Not Paid';
  perDay: number;
  present: number;
  absent: number;
  presentAmount: number;
  absentAmount: number;
  advance: number;
  total: number;
}

export interface NewSalary {
  employeeId: number;
  from: string;
  to: string;
  total: number;
  givenDate: string;
}
