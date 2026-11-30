import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { buildTestApp } from '../../helpers/testApp.js';
import { createMemoryDepartmentsRepository } from './departments.memory.js';

function setup() {
  const departments = createMemoryDepartmentsRepository([{ id: 1, name: 'HAMAL' }, { id: 2, name: 'DRIVER' }]);
  return { ...buildTestApp({ repos: { departments } }), departments };
}

describe('/api/departments', () => {
  it('requires auth', async () => {
    await request(setup().app).get('/api/departments').expect(401);
  });
  it('lists', async () => {
    const res = await (await setup().agent()).get('/api/departments').expect(200);
    expect(res.body).toEqual([{ id: 2, name: 'DRIVER' }, { id: 1, name: 'HAMAL' }]);
  });
  it('creates, validates (required, max 50)', async () => {
    const api = await setup().agent();
    const res = await api.post('/api/departments').send({ name: ' OFFICE ' }).expect(201);
    expect(res.body).toEqual({ id: 3, name: 'OFFICE' });
    await api.post('/api/departments').send({ name: '' }).expect(422);
    await api.post('/api/departments').send({ name: 'x'.repeat(51) }).expect(422);
  });
  it('renames (deviation: PHP edit page was missing) and 404s', async () => {
    const api = await setup().agent();
    const res = await api.put('/api/departments/1').send({ name: 'LOADER' }).expect(200);
    expect(res.body).toEqual({ id: 1, name: 'LOADER' });
    await api.put('/api/departments/9').send({ name: 'X' }).expect(404);
  });
  it('deletes, 404 when missing', async () => {
    const api = await setup().agent();
    await api.delete('/api/departments/1').expect(204);
    await api.delete('/api/departments/1').expect(404);
  });
});
