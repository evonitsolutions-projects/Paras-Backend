import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { isoDate } from '../../../src/modules/attendance/attendance.service.js';
import { buildTestApp } from '../../helpers/testApp.js';
import { createMemoryAttendanceRepository } from './attendance.memory.js';

const employees = [{ id: 1, name: 'Ravi Patil' }, { id: 2, name: 'Amit Shah' }];
const today = isoDate(new Date());

function app(seed: Parameters<typeof createMemoryAttendanceRepository>[1] = []) {
  const repo = createMemoryAttendanceRepository(employees, seed);
  return { repo, ...buildTestApp({ repos: { attendance: repo } }) };
}

describe('attendance routes', () => {
  it('requires authentication', async () => {
    expect((await request(app().app).get('/api/attendance')).status).toBe(401);
  });

  it('POST adds today once, then 409', async () => {
    const { agent, repo } = app();
    const api = await agent();
    const entries = [{ employeeId: 1, status: 1 }, { employeeId: 2, status: 0 }];
    const res = await api.post('/api/attendance').send({ entries }).expect(201);
    expect(res.body).toEqual({ date: today, added: 2 });
    expect(repo.rows).toHaveLength(2);
    const dup = await api.post('/api/attendance').send({ entries }).expect(409);
    expect(dup.body.error.message).toMatch(/already/i);
  });

  it('POST validates entries', async () => {
    const { agent } = app();
    const api = await agent();
    await api.post('/api/attendance').send({ entries: [] }).expect(422);
    await api.post('/api/attendance').send({ entries: [{ employeeId: 1, status: 5 }] }).expect(422);
    await api.post('/api/attendance').send({ entries: [{ employeeId: 1, status: 1 }, { employeeId: 1, status: 0 }] }).expect(422);
    await api.post('/api/attendance').send({ entries: [{ employeeId: 99, status: 1 }] }).expect(422);
  });

  it('GET list/summary/per-employee by date range', async () => {
    const { agent } = app([
      { id: 1, employeeId: 1, date: '2026-01-05', status: 1 },
      { id: 2, employeeId: 1, date: '2026-01-06', status: 0 },
      { id: 3, employeeId: 2, date: '2026-02-01', status: 1 },
    ]);
    const api = await agent();
    expect((await api.get('/api/attendance?from=2026-01-01&to=2026-01-31').expect(200)).body).toHaveLength(2);
    const sum = (await api.get('/api/attendance/summary?from=2026-01-01&to=2026-01-31').expect(200)).body;
    expect(sum.rows).toEqual([
      { employeeId: 1, name: 'Ravi Patil', present: 1, absent: 1 },
      { employeeId: 2, name: 'Amit Shah', present: 0, absent: 0 },
    ]);
    const one = (await api.get('/api/attendance/employee/1?from=2026-01-01&to=2026-01-31').expect(200)).body;
    expect(one).toMatchObject({ present: 1, absent: 1, employee: { name: 'Ravi Patil' } });
    await api.get('/api/attendance/employee/9').expect(404);
    await api.get('/api/attendance/employee/x').expect(422);
    await api.get('/api/attendance/summary?from=bad').expect(422);
  });
});
