/** add_attendance.status: 1 = Present, 0 = Absent. */
export type AttendanceStatus = 1 | 0;

export interface AttendanceRecord {
  id: number;
  employeeId: number;
  date: string;
  status: AttendanceStatus;
}

export interface AttendanceEntry {
  employeeId: number;
  status: AttendanceStatus;
}

/** One row of view_attendance: per employee counts inside [from, to]. */
export interface AttendanceSummaryRow {
  employeeId: number;
  name: string;
  present: number;
  absent: number;
}

export interface AttendanceSummary {
  from: string;
  to: string;
  rows: AttendanceSummaryRow[];
}

/** view_emp_attendence. */
export interface EmployeeAttendance {
  employee: { id: number; name: string };
  from: string;
  to: string;
  records: AttendanceRecord[];
  present: number;
  absent: number;
}

export interface AddAttendanceResult {
  date: string;
  added: number;
}
