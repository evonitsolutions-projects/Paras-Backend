import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { buildTestApp } from '../../helpers/testApp.js';
import { createMemoryPositionsRepository } from './positions.memory.js';

function setup() {
  const positions = createMemoryPositionsRepository([{ id: 1, name: 'DRIVER', perDaySalary: 700 }]);
  return { ...buildTestApp({ repos: { positions } }), positions };
}

describe('/api/positions', () => {
  it('requires auth', async () => {
    await request(setup().app).get('/api/positions').expect(401);
  });
  it('lists with numeric perDaySalary', async () => {
    const res = await (await setup().agent()).get('/api/positions').expect(200);
    expect(res.body).toEqual([{ id: 1, name: 'DRIVER', perDaySalary: 700 }]);
  });
  it('creates', async () => {
    const api = await setup().agent();
    const res = await api.post('/api/positions').send({ name: ' MANAGER ', perDaySalary: 270.5 }).expect(201);
    expect(res.body).toEqual({ id: 2, name: 'MANAGER', perDaySalary: 270.5 });
  });
  it('accepts a numeric string salary, rejects negative / non-numeric / missing', async () => {
    const api = await setup().agent();
    await api.post('/api/positions').send({ name: 'A', perDaySalary: '500' }).expect(201);
    await api.post('/api/positions').send({ name: 'A', perDaySalary: -1 }).expect(422);
    await api.post('/api/positions').send({ name: 'A', perDaySalary: 'abc' }).expect(422);
    await api.post('/api/positions').send({ name: 'A' }).expect(422);
    await api.post('/api/positions').send({ name: '', perDaySalary: 5 }).expect(422);
  });
  it('updates and 404s', async () => {
    const api = await setup().agent();
    const res = await api.put('/api/positions/1').send({ name: 'DRIVER', perDaySalary: 800 }).expect(200);
    expect(res.body.perDaySalary).toBe(800);
    await api.put('/api/positions/9').send({ name: 'X', perDaySalary: 1 }).expect(404);
  });
  it('deletes', async () => {
    const api = await setup().agent();
    await api.delete('/api/positions/1').expect(204);
    await api.delete('/api/positions/1').expect(404);
  });
});
