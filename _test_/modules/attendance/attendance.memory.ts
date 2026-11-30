import type { AttendanceRepository } from '../../../src/modules/attendance/attendance.repository.js';
import type { AttendanceRecord } from '../../../src/modules/attendance/attendance.types.js';

export function createMemoryAttendanceRepository(
  employees: { id: number; name: string }[] = [],
  seed: AttendanceRecord[] = [],
): AttendanceRepository & { rows: AttendanceRecord[] } {
  const rows = seed.map((r) => ({ ...r }));
  let next = Math.max(0, ...rows.map((r) => r.id)) + 1;
  const inRange = (r: AttendanceRecord, from: string, to: string) => r.date >= from && r.date <= to;
  return {
    rows,
    async list(from, to) {
      return rows.filter((r) => (!from || r.date >= from) && (!to || r.date <= to)).map((r) => ({ ...r }));
    },
    async countForDate(date) {
      return rows.filter((r) => r.date === date).length;
    },
    async existingEmployeeIds(ids) {
      return ids.filter((id) => employees.some((e) => e.id === id));
    },
    async insertForDate(date, entries) {
      for (const e of entries) rows.push({ id: next++, employeeId: e.employeeId, date, status: e.status });
    },
    async summary(from, to) {
      return employees
        .filter((e) => rows.some((r) => r.employeeId === e.id))
        .map((e) => {
          const mine = rows.filter((r) => r.employeeId === e.id && inRange(r, from, to));
          return { employeeId: e.id, name: e.name, present: mine.filter((r) => r.status === 1).length, absent: mine.filter((r) => r.status === 0).length };
        });
    },
    async employeeName(id) {
      return employees.find((e) => e.id === id)?.name ?? null;
    },
    async forEmployee(id, from, to) {
      return rows.filter((r) => r.employeeId === id && inRange(r, from, to)).map((r) => ({ ...r }));
    },
  };
}
