import type { ServiceContext } from '../../container.js';
import { NotFoundError, ValidationError } from '../../core/errors.js';
import type { AdvanceBody } from './advances.schema.js';
import type { Advance, AdvanceStatus } from './advances.types.js';

export interface AdvancesService {
  list(status?: AdvanceStatus): Promise<Advance[]>;
  /** add_advance_pay.php: dated today, starts as not returned. */
  give(body: AdvanceBody): Promise<Advance>;
  /** "Accept Advance Money": like the PHP, ALL of the employee's advances become returned. */
  accept(employeeId: number): Promise<{ updated: number }>;
}

const pad = (n: number) => String(n).padStart(2, '0');

export function createAdvancesService(ctx: ServiceContext, now: () => Date = () => new Date()): AdvancesService {
  const repo = ctx.repos.advances;
  return {
    list: (status) => repo.list(status),
    async give(body) {
      if (!(await repo.employeeExists(body.employeeId))) {
        throw new ValidationError('Employee not found', [{ path: 'employeeId', message: 'Employee not found' }]);
      }
      const d = now();
      const id = await repo.create({ ...body, date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` });
      const created = await repo.get(id);
      if (!created) throw new NotFoundError('Advance not found');
      return created;
    },
    async accept(employeeId) {
      const updated = await repo.markReturned(employeeId);
      if (updated === 0) throw new NotFoundError('No pending advances for this employee');
      return { updated };
    },
  };
}
