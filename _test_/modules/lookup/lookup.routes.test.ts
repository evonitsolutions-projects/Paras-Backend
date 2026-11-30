import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { buildTestApp } from '../../helpers/testApp.js';
import { createMemoryLookupRepository } from './lookup.memory.js';

function setup() {
  const lookup = createMemoryLookupRepository({
    customers: [{ id: 1, name: 'Ravi Patil', phone: '9876543210' }, { id: 2, name: 'Sita', phone: '9000000001' }],
    cities: [{ value: 1, label: 'KHANAPUR' }, { value: 2, label: 'BEEDI' }],
    materials: [{ value: 1, label: 'BOX' }],
    vehicleTypes: [{ value: 1, label: 'Tempo' }],
  });
  return { ...buildTestApp({ repos: { lookup } }), lookup };
}

describe('/api/lookup', () => {
  it('requires auth', async () => {
    await request(setup().app).get('/api/lookup/customers').expect(401);
  });
  it('customers by name', async () => {
    const res = await (await setup().agent()).get('/api/lookup/customers?q=rav').expect(200);
    expect(res.body).toEqual([{ value: 1, label: 'Ravi Patil' }]);
  });
  it('customers by phone', async () => {
    const res = await (await setup().agent()).get('/api/lookup/customers?q=9000').expect(200);
    expect(res.body).toEqual([{ value: 2, label: 'Sita' }]);
  });
  it('empty q returns everything up to the limit of 20; q is trimmed', async () => {
    const { agent, lookup } = setup();
    const api = await agent();
    await api.get('/api/lookup/cities').expect(200);
    await api.get('/api/lookup/cities?q=%20bee%20').expect(200);
    expect(lookup.calls).toEqual([{ q: '', limit: 20 }, { q: 'bee', limit: 20 }]);
  });
  it('cities, materials, vehicle types', async () => {
    const api = await setup().agent();
    expect((await api.get('/api/lookup/cities?q=bee').expect(200)).body).toEqual([{ value: 2, label: 'BEEDI' }]);
    expect((await api.get('/api/lookup/materials?q=bo').expect(200)).body).toEqual([{ value: 1, label: 'BOX' }]);
    expect((await api.get('/api/lookup/vehicle-types').expect(200)).body).toEqual([{ value: 1, label: 'Tempo' }]);
  });
  it('rejects an overlong q', async () => {
    await (await setup().agent()).get(`/api/lookup/customers?q=${'a'.repeat(101)}`).expect(422);
  });
});
