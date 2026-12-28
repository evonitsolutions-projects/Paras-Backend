import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { buildTestApp } from '../../helpers/testApp.js';
import { createMemoryMaterialsRepository } from './materials.memory.js';

function setup() {
  const materials = createMemoryMaterialsRepository([{ id: 1, name: 'BOX' }, { id: 2, name: 'BAG' }]);
  return { ...buildTestApp({ repos: { materials } }), materials };
}

describe('/api/materials', () => {
  it('requires auth', async () => {
    await request(setup().app).get('/api/materials').expect(401);
  });
  it('lists', async () => {
    const api = await setup().agent();
    const res = await api.get('/api/materials').expect(200);
    expect(res.body).toMatchObject([{ id: 2, name: 'BAG' }, { id: 1, name: 'BOX' }]);
  });
  it('creates with trimmed name', async () => {
    const { agent, materials } = setup();
    const api = await agent();
    const res = await api.post('/api/materials').send({ name: '  CYCLE ' }).expect(201);
    expect(res.body).toEqual({ id: 3, name: 'CYCLE' });
    expect(materials.rows).toHaveLength(3);
  });
  it('rejects empty and over-50-char names', async () => {
    const api = await setup().agent();
    await api.post('/api/materials').send({ name: ' ' }).expect(422);
    await api.post('/api/materials').send({ name: 'x'.repeat(51) }).expect(422);
  });
  it('deletes, 404 when missing', async () => {
    const { agent, materials } = setup();
    const api = await agent();
    await api.delete('/api/materials/1').expect(204);
    expect(materials.rows).toHaveLength(1);
    await api.delete('/api/materials/1').expect(404);
  });
});
