import type { ServiceContext } from '../../container.js';
import { ConflictError, NotFoundError, ValidationError } from '../../core/errors.js';
import type { CalculateQuery, GiveSalaryBody, SalaryListQuery } from './salary.schema.js';
import type { SalaryFacts, SalaryPreview, SalaryRecord } from './salary.types.js';

export interface SalaryService {
  /** "Get Salary" panel; 404 when the employee has no attendance in the range (PHP shows nothing). */
  calculate(q: CalculateQuery): Promise<SalaryPreview>;
  /** "Give Salary": recomputes server-side and inserts a Paid salary_details row in a transaction. */
  give(body: GiveSalaryBody): Promise<SalaryRecord>;
  list(q: SalaryListQuery): Promise<SalaryRecord[]>;
}

/**
 * Legacy PHP formula as-is: (present x perDay) - (absent x perDay) - unreturned advances in range.
 * Absent days are subtracted on top of not being paid; the total can be negative.
 */
export const calcSalary = (f: Pick<SalaryFacts, 'present' | 'absent' | 'perDay' | 'advance'>): number =>
  Math.round((f.present * f.perDay - f.absent * f.perDay - f.advance) * 100) / 100;

const pad = (n: number) => String(n).padStart(2, '0');

export function createSalaryService(ctx: ServiceContext, now: () => Date = () => new Date()): SalaryService {
  const repo = ctx.repos.salary;

  function assertCalculable(f: SalaryFacts | null): SalaryFacts {
    if (!f) throw new NotFoundError('Employee not found');
    if (f.attendanceRows === 0) throw new NotFoundError('No attendance found for this employee in the selected range');
    return f;
  }

  return {
    async calculate({ employeeId, from, to }) {
      const f = assertCalculable(await repo.getFacts(employeeId, from, to));
      return {
        employeeId,
        name: f.name,
        department: f.department,
        position: f.position,
        from,
        to,
        status: f.paid ? 'Paid' : 'Not Paid',
        perDay: f.perDay,
        present: f.present,
        absent: f.absent,
        presentAmount: f.present * f.perDay,
        absentAmount: -(f.absent * f.perDay),
        advance: f.advance,
        total: calcSalary(f),
      };
    },
    async give({ employeeId, from, to }) {
      const d = now();
      const givenDate = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
      return repo.tx(async (core) => {
        const f = assertCalculable(await core.getFacts(employeeId, from, to));
        if (f.paid) throw new ConflictError('Salary is already paid for this period');
        const total = calcSalary(f);
        // salary_details.total_salary is varchar(10)
        if (Math.abs(total) >= 1e8) throw new ValidationError('Salary total out of range', [{ path: 'total', message: 'Too large' }]);
        const id = await core.insert({ employeeId, from, to, total, givenDate });
        const rec = await core.get(id);
        if (!rec) throw new NotFoundError('Salary record not found');
        return rec;
      });
    },
    list: ({ from, to }) => repo.list(from, to),
  };
}
