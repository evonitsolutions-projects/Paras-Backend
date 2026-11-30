import { describe, expect, it } from 'vitest';
import { createContainer } from '../../../src/container.js';
import { ConflictError, NotFoundError, ValidationError } from '../../../src/core/errors.js';
import { createAttendanceService } from '../../../src/modules/attendance/attendance.service.js';
import { testEnv } from '../../helpers/testApp.js';
import { createMemoryAttendanceRepository } from './attendance.memory.js';

const employees = [{ id: 1, name: 'Ravi Patil' }, { id: 2, name: 'Amit Shah' }];
const NOW = new Date(2026, 10, 21, 10, 0, 0); // 2026-11-21 local

function setup(seed = [{ id: 1, employeeId: 1, date: '2026-11-02', status: 1 as const }, { id: 2, employeeId: 1, date: '2026-11-03', status: 0 as const }]) {
  const repo = createMemoryAttendanceRepository(employees, seed);
  const ctx = createContainer({ env: testEnv(), repos: { attendance: repo } });
  return { repo, svc: createAttendanceService(ctx, () => NOW) };
}

describe('attendance service', () => {
  it('adds one row per employee for today', async () => {
    const { svc, repo } = setup();
    expect(await svc.add({ entries: [{ employeeId: 1, status: 1 }, { employeeId: 2, status: 0 }] })).toEqual({ date: '2026-11-21', added: 2 });
    expect(repo.rows.filter((r) => r.date === '2026-11-21')).toHaveLength(2);
  });

  it('saves nothing and conflicts when any row exists for today', async () => {
    const { svc, repo } = setup([{ id: 1, employeeId: 1, date: '2026-11-21', status: 1 }]);
    await expect(svc.add({ entries: [{ employeeId: 2, status: 1 }] })).rejects.toBeInstanceOf(ConflictError);
    expect(repo.rows).toHaveLength(1);
  });

  it('only today may be marked; unknown employees rejected', async () => {
    const { svc } = setup();
    await expect(svc.add({ date: '2026-11-20', entries: [{ employeeId: 1, status: 1 }] })).rejects.toBeInstanceOf(ValidationError);
    await expect(svc.add({ date: '2026-11-21', entries: [{ employeeId: 9, status: 1 }] })).rejects.toBeInstanceOf(ValidationError);
  });

  it('summary defaults to month start..today and counts inclusive ranges', async () => {
    const { svc } = setup();
    const s = await svc.summary({});
    expect(s).toMatchObject({ from: '2026-11-01', to: '2026-11-21', rows: [{ employeeId: 1, present: 1, absent: 1 }] });
    expect((await svc.summary({ from: '2026-11-02', to: '2026-11-02' })).rows[0]).toMatchObject({ present: 1, absent: 0 });
  });

  it('per-employee view returns rows and counts, 404 for unknown employee', async () => {
    const { svc } = setup();
    const v = await svc.forEmployee(1, { from: '2026-11-01', to: '2026-11-30' });
    expect(v).toMatchObject({ employee: { id: 1, name: 'Ravi Patil' }, present: 1, absent: 1 });
    expect(v.records).toHaveLength(2);
    await expect(svc.forEmployee(9, {})).rejects.toBeInstanceOf(NotFoundError);
  });
});
