import { describe, expect, it } from 'vitest';
import { createContainer } from '../../../src/container.js';
import { NotFoundError, ValidationError } from '../../../src/core/errors.js';
import { createAdvancesService } from '../../../src/modules/advances/advances.service.js';
import type { Advance } from '../../../src/modules/advances/advances.types.js';
import { testEnv } from '../../helpers/testApp.js';
import { createMemoryAdvancesRepository } from './advances.memory.js';

const adv = (id: number, employeeId: number, status: 0 | 1): Advance => ({ id, employeeId, employeeName: `Emp ${employeeId}`, amount: 500, purpose: 'x', date: '2026-11-01', status });

function setup(seed: Advance[] = []) {
  const repo = createMemoryAdvancesRepository([1, 2], seed);
  const ctx = createContainer({ env: testEnv(), repos: { advances: repo } });
  return { repo, svc: createAdvancesService(ctx, () => new Date(2026, 10, 21)) };
}

describe('advances service', () => {
  it('gives an advance dated today with status not returned', async () => {
    const { svc } = setup();
    expect(await svc.give({ employeeId: 1, amount: 1500, purpose: 'Medical' })).toMatchObject({ employeeId: 1, amount: 1500, date: '2026-11-21', status: 0 });
  });

  it('rejects an unknown employee', async () => {
    const { svc } = setup();
    await expect(svc.give({ employeeId: 9, amount: 10, purpose: 'x' })).rejects.toBeInstanceOf(ValidationError);
  });

  it('accept flips ALL of that employee\'s advances only', async () => {
    const { svc, repo } = setup([adv(1, 1, 0), adv(2, 1, 0), adv(3, 2, 0)]);
    expect(await svc.accept(1)).toEqual({ updated: 2 });
    expect(repo.rows.map((r) => r.status)).toEqual([1, 1, 0]);
    await expect(svc.accept(1)).rejects.toBeInstanceOf(NotFoundError);
  });

  it('lists by status', async () => {
    const { svc } = setup([adv(1, 1, 0), adv(2, 1, 1)]);
    expect((await svc.list(0)).map((a) => a.id)).toEqual([1]);
    expect((await svc.list(1)).map((a) => a.id)).toEqual([2]);
    expect(await svc.list()).toHaveLength(2);
  });
});
