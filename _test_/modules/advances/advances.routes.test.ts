import request from 'supertest';
import { describe, expect, it } from 'vitest';
import type { Advance } from '../../../src/modules/advances/advances.types.js';
import { buildTestApp } from '../../helpers/testApp.js';
import { createMemoryAdvancesRepository } from './advances.memory.js';

const adv = (id: number, employeeId: number, status: 0 | 1): Advance => ({ id, employeeId, employeeName: `Emp ${employeeId}`, amount: 500, purpose: 'x', date: '2026-11-01', status });

function app(seed: Advance[] = []) {
  return buildTestApp({ repos: { advances: createMemoryAdvancesRepository([1, 2], seed) } });
}

describe('advances routes', () => {
  it('requires authentication', async () => {
    expect((await request(app().app).get('/api/advances')).status).toBe(401);
    expect((await request(app().app).post('/api/advances/employees/1/accept')).status).toBe(401);
  });

  it('gives and lists advances, filtered by status', async () => {
    const { agent } = app();
    const api = await agent();
    const res = await api.post('/api/advances').send({ employeeId: 1, amount: 700, purpose: 'Festival' }).expect(201);
    expect(res.body).toMatchObject({ amount: 700, status: 0 });
    expect((await api.get('/api/advances?status=0').expect(200)).body).toHaveLength(1);
    expect((await api.get('/api/advances?status=1').expect(200)).body).toHaveLength(0);
    await api.get('/api/advances?status=7').expect(422);
  });

  it('validates the body', async () => {
    const { agent } = app();
    const api = await agent();
    await api.post('/api/advances').send({ employeeId: 1, amount: 0, purpose: 'x' }).expect(422);
    await api.post('/api/advances').send({ employeeId: 1, amount: 5, purpose: '' }).expect(422);
    await api.post('/api/advances').send({ employeeId: 99, amount: 5, purpose: 'x' }).expect(422);
  });

  it('accept marks all of the employee\'s advances returned', async () => {
    const { agent } = app([adv(1, 1, 0), adv(2, 1, 0)]);
    const api = await agent();
    expect((await api.post('/api/advances/employees/1/accept').expect(200)).body).toEqual({ updated: 2 });
    await api.post('/api/advances/employees/1/accept').expect(404);
    expect((await api.get('/api/advances?status=1').expect(200)).body).toHaveLength(2);
  });
});
