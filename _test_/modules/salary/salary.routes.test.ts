import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { buildTestApp } from '../../helpers/testApp.js';
import { createMemorySalaryRepository, sampleFacts } from './salary.memory.js';

function app() {
  return buildTestApp({ repos: { salary: createMemorySalaryRepository([sampleFacts()]) } });
}
const qs = 'employeeId=1&from=2026-11-01&to=2026-11-20';

describe('salary routes', () => {
  it('requires authentication', async () => {
    const { app: a } = app();
    expect((await request(a).get(`/api/salary/calculate?${qs}`)).status).toBe(401);
    expect((await request(a).post('/api/salary').send({})).status).toBe(401);
  });

  it('calculate returns the PHP formula result', async () => {
    const { agent } = app();
    const api = await agent();
    const res = await api.get(`/api/salary/calculate?${qs}`).expect(200);
    expect(res.body).toMatchObject({ total: 5100, presentAmount: 7000, absentAmount: -1400, advance: 500, status: 'Not Paid' });
  });

  it('validates query/body (422), unknown employee 404', async () => {
    const { agent } = app();
    const api = await agent();
    await api.get('/api/salary/calculate?employeeId=1&from=2026-11-20&to=2026-11-01').expect(422);
    await api.get('/api/salary/calculate?employeeId=x&from=2026-11-01&to=2026-11-20').expect(422);
    await api.get('/api/salary/calculate?employeeId=9&from=2026-11-01&to=2026-11-20').expect(404);
    await api.post('/api/salary').send({ employeeId: 1 }).expect(422);
  });

  it('give creates a Paid record ignoring a client supplied total, then 409, then lists it', async () => {
    const { agent } = app();
    const api = await agent();
    const res = await api.post('/api/salary').send({ employeeId: 1, from: '2026-11-01', to: '2026-11-20', total: 999999 }).expect(201);
    expect(res.body).toMatchObject({ total: 5100, status: 'Paid', employeeName: 'Ravi Patil' });
    await api.post('/api/salary').send({ employeeId: 1, from: '2026-11-01', to: '2026-11-20' }).expect(409);
    expect((await api.get('/api/salary').expect(200)).body).toHaveLength(1);
    await api.get('/api/salary?from=bad').expect(422);
  });
});
