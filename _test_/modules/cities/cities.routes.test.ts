import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { buildTestApp } from '../../helpers/testApp.js';
import { createMemoryCitiesRepository } from './cities.memory.js';

function setup() {
  const cities = createMemoryCitiesRepository([{ id: 1, name: 'KHANAPUR' }, { id: 2, name: 'BEEDI' }]);
  return { ...buildTestApp({ repos: { cities } }), cities };
}

describe('/api/cities', () => {
  it('requires auth', async () => {
    await request(setup().app).get('/api/cities').expect(401);
  });
  it('lists by name', async () => {
    const res = await (await setup().agent()).get('/api/cities').expect(200);
    expect(res.body.map((c: { name: string }) => c.name)).toEqual(['BEEDI', 'KHANAPUR']);
  });
  it('creates and rejects a duplicate (case-insensitive) with 409 "Place Already Exist"', async () => {
    const api = await setup().agent();
    const res = await api.post('/api/cities').send({ name: ' Nandgad ' }).expect(201);
    expect(res.body).toEqual({ id: 3, name: 'Nandgad' });
    const dup = await api.post('/api/cities').send({ name: 'khanapur' }).expect(409);
    expect(dup.body.error.message).toBe('Place Already Exist');
  });
  it('validates name (required, max 30)', async () => {
    const api = await setup().agent();
    await api.post('/api/cities').send({ name: '' }).expect(422);
    await api.post('/api/cities').send({ name: 'x'.repeat(31) }).expect(422);
  });
  it('renames, allowing the same name on the same row, rejecting another row\'s name', async () => {
    const api = await setup().agent();
    await api.put('/api/cities/1').send({ name: 'KHANAPUR' }).expect(200);
    await api.put('/api/cities/1').send({ name: 'BEEDI' }).expect(409);
    const res = await api.put('/api/cities/1').send({ name: 'KITTUR' }).expect(200);
    expect(res.body).toEqual({ id: 1, name: 'KITTUR' });
    await api.put('/api/cities/9').send({ name: 'ZZ' }).expect(404);
  });
  it('deletes', async () => {
    const api = await setup().agent();
    await api.delete('/api/cities/1').expect(204);
    await api.delete('/api/cities/1').expect(404);
  });
});
