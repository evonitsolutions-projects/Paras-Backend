import type { ServiceContext } from '../../container.js';
import { ConflictError, NotFoundError, ValidationError } from '../../core/errors.js';
import type { AddAttendanceBody, RangeQuery } from './attendance.schema.js';
import type { AddAttendanceResult, AttendanceRecord, AttendanceSummary, EmployeeAttendance } from './attendance.types.js';

export interface AttendanceService {
  list(range: RangeQuery): Promise<AttendanceRecord[]>;
  /** add_attendance.php: today only; nothing is saved when ANY row exists for the day. */
  add(body: AddAttendanceBody): Promise<AddAttendanceResult>;
  /** view_attendance: defaults to first day of the current month .. today. */
  summary(range: RangeQuery): Promise<AttendanceSummary>;
  forEmployee(employeeId: number, range: RangeQuery): Promise<EmployeeAttendance>;
}

const pad = (n: number) => String(n).padStart(2, '0');
export const isoDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function createAttendanceService(ctx: ServiceContext, now: () => Date = () => new Date()): AttendanceService {
  const repo = ctx.repos.attendance;
  const defaults = (range: RangeQuery) => {
    const d = now();
    return { from: range.from ?? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`, to: range.to ?? isoDate(d) };
  };

  return {
    list: (range) => repo.list(range.from, range.to),
    async add(body) {
      const today = isoDate(now());
      if (body.date && body.date !== today) throw new ValidationError('Attendance can only be marked for today', [{ path: 'date', message: `Must be ${today}` }]);
      const known = new Set(await repo.existingEmployeeIds(body.entries.map((e) => e.employeeId)));
      const unknown = body.entries.filter((e) => !known.has(e.employeeId));
      if (unknown.length) {
        throw new ValidationError('Unknown employee', unknown.map((e) => ({ path: 'entries.employeeId', message: `Employee ${e.employeeId} not found` })));
      }
      if ((await repo.countForDate(today)) > 0) throw new ConflictError('Todays Attendence is already Addedd..');
      await repo.insertForDate(today, body.entries);
      return { date: today, added: body.entries.length };
    },
    async summary(range) {
      const { from, to } = defaults(range);
      return { from, to, rows: await repo.summary(from, to) };
    },
    async forEmployee(employeeId, range) {
      const { from, to } = defaults(range);
      const name = await repo.employeeName(employeeId);
      if (name === null) throw new NotFoundError('Employee not found');
      const records = await repo.forEmployee(employeeId, from, to);
      return {
        employee: { id: employeeId, name },
        from,
        to,
        records,
        present: records.filter((r) => r.status === 1).length,
        absent: records.filter((r) => r.status === 0).length,
      };
    },
  };
}
