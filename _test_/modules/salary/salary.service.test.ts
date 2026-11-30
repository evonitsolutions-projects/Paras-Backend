import { describe, expect, it } from 'vitest';
import { createContainer } from '../../../src/container.js';
import { ConflictError, NotFoundError } from '../../../src/core/errors.js';
import { calcSalary, createSalaryService } from '../../../src/modules/salary/salary.service.js';
import { testEnv } from '../../helpers/testApp.js';
import { createMemorySalaryRepository, sampleFacts, type FactsSeed } from './salary.memory.js';

function setup(facts: FactsSeed[] = [sampleFacts()]) {
  const repo = createMemorySalaryRepository(facts);
  const ctx = createContainer({ env: testEnv(), repos: { salary: repo } });
  return { repo, svc: createSalaryService(ctx, () => new Date(2026, 10, 21)) };
}
const q = { employeeId: 1, from: '2026-11-01', to: '2026-11-20' };

describe('calcSalary (PHP formula)', () => {
  it('(present x perDay) - (absent x perDay) - advance', () => {
    expect(calcSalary({ present: 10, absent: 2, perDay: 700, advance: 500 })).toBe(5100);
  });
  it('can go negative and ignores nothing', () => {
    expect(calcSalary({ present: 0, absent: 3, perDay: 100, advance: 50 })).toBe(-350);
  });
});

describe('salary service', () => {
  it('previews the calculation', async () => {
    const { svc } = setup();
    expect(await svc.calculate(q)).toMatchObject({
      status: 'Not Paid', perDay: 700, present: 10, absent: 2, presentAmount: 7000, absentAmount: -1400, advance: 500, total: 5100,
    });
  });

  it('404 for unknown employee or when there is no attendance in range', async () => {
    const { svc } = setup([sampleFacts({ attendanceRows: 0, present: 0, absent: 0 })]);
    await expect(svc.calculate({ ...q, employeeId: 9 })).rejects.toBeInstanceOf(NotFoundError);
    await expect(svc.calculate(q)).rejects.toBeInstanceOf(NotFoundError);
  });

  it('give inserts a Paid row dated today inside a transaction, with a server computed total', async () => {
    const { svc, repo } = setup();
    const rec = await svc.give(q);
    expect(rec).toMatchObject({ employeeId: 1, total: 5100, givenDate: '2026-11-21', status: 'Paid', from: '2026-11-01', to: '2026-11-20' });
    expect(repo.txCount).toBe(1);
    expect((await svc.calculate(q)).status).toBe('Paid');
  });

  it('refuses to give the same salary twice', async () => {
    const { svc, repo } = setup();
    await svc.give(q);
    await expect(svc.give(q)).rejects.toBeInstanceOf(ConflictError);
    expect(repo.rows).toHaveLength(1);
  });

  it('list filters by given date', async () => {
    const { svc } = setup();
    await svc.give(q);
    expect(await svc.list({ from: '2026-11-21', to: '2026-11-21' })).toHaveLength(1);
    expect(await svc.list({ from: '2026-12-01' })).toHaveLength(0);
  });
});
