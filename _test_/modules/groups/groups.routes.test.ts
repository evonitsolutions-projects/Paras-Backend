import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { buildTestApp } from '../../helpers/testApp.js';
import { createMemoryMembersRepository } from '../members/members.memory.js';
import { createMemoryGroupsRepository } from './groups.memory.js';

const cust = (id: number) => ({ id, name: `C${id}`, phone: '', phone1: '', email: '', landmark: 'L', city: '', state: '', pincode: '' });

function setup() {
  const groups = createMemoryGroupsRepository([{ id: 1, name: 'ROUTE 1', description: 'KITTUR ROUTE', date: '2023-07-10' }], [{ groupId: 1, customerId: 1 }]);
  const members = createMemoryMembersRepository([cust(1), cust(2), cust(3)]);
  return { ...buildTestApp({ repos: { groups, members } }), groups, members };
}

describe('/api/groups', () => {
  it('requires auth', async () => {
    await request(setup().app).get('/api/groups').expect(401);
  });

  it('lists and gets', async () => {
    const api = await setup().agent();
    const res = await api.get('/api/groups').expect(200);
    expect(res.body).toEqual([{ id: 1, name: 'ROUTE 1', description: 'KITTUR ROUTE', date: '2023-07-10' }]);
    await api.get('/api/groups/1').expect(200);
    await api.get('/api/groups/9').expect(404);
  });

  it('creates with today as date; description optional on create', async () => {
    const api = await setup().agent();
    const res = await api.post('/api/groups').send({ name: ' ROUTE 2 ' }).expect(201);
    expect(res.body).toMatchObject({ id: 2, name: 'ROUTE 2', description: '' });
    expect(res.body.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    await api.post('/api/groups').send({ name: '' }).expect(422);
  });

  it('updates name/description only (date unchanged); description required on update', async () => {
    const api = await setup().agent();
    const res = await api.put('/api/groups/1').send({ name: 'R1b', description: 'new' }).expect(200);
    expect(res.body).toEqual({ id: 1, name: 'R1b', description: 'new', date: '2023-07-10' });
    await api.put('/api/groups/1').send({ name: 'R1b', description: '' }).expect(422);
    await api.put('/api/groups/9').send({ name: 'x', description: 'y' }).expect(404);
  });

  it('deletes a group together with its memberships', async () => {
    const { agent, groups } = setup();
    const api = await agent();
    await api.delete('/api/groups/1').expect(204);
    expect(groups.pairs).toHaveLength(0);
    await api.delete('/api/groups/1').expect(404);
  });

  it('lists member customer ids', async () => {
    const api = await setup().agent();
    const res = await api.get('/api/groups/1/members').expect(200);
    expect(res.body).toEqual([1]);
    await api.get('/api/groups/9/members').expect(404);
  });

  it('adds customers, skipping those already in the group, returning the count added', async () => {
    const { agent, groups } = setup();
    const api = await agent();
    const res = await api.post('/api/groups/1/members').send({ customerIds: [1, 2, 3, 3] }).expect(200);
    expect(res.body).toEqual({ added: 2 });
    expect(groups.pairs.map((p) => p.customerId).sort()).toEqual([1, 2, 3]);
  });

  it('rejects empty list, unknown customers, unknown group', async () => {
    const api = await setup().agent();
    await api.post('/api/groups/1/members').send({ customerIds: [] }).expect(422);
    const bad = await api.post('/api/groups/1/members').send({ customerIds: [1, 99] }).expect(422);
    expect(bad.body.error.message).toMatch(/99/);
    await api.post('/api/groups/9/members').send({ customerIds: [1] }).expect(404);
  });

  it('removes one customer from a group', async () => {
    const { agent, groups } = setup();
    const api = await agent();
    await api.delete('/api/groups/1/members/1').expect(204);
    expect(groups.pairs).toHaveLength(0);
    await api.delete('/api/groups/1/members/1').expect(404);
  });
});
