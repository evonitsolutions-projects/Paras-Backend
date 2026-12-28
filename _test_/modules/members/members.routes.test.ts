import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { buildTestApp } from '../../helpers/testApp.js';
import { createMemoryGroupsRepository } from '../groups/groups.memory.js';
import { createMemoryMembersRepository } from './members.memory.js';

const base = { name: 'Ravi Patil', phone: '9876543210', phone1: '', email: 'ravi@x.com', landmark: 'Market', city: 'Belgaum', state: '', pincode: '' };
const body = { name: 'Sita Rao', phone: '9000000000', phone1: '', email: '', landmark: 'Temple', city: 'Khanapur' };

function setup() {
  const members = createMemoryMembersRepository([{ id: 1, ...base }]);
  const groups = createMemoryGroupsRepository([{ id: 1, name: 'R1', description: '', date: '2023-07-10' }], [{ groupId: 1, customerId: 1 }]);
  return { ...buildTestApp({ repos: { members, groups } }), members, groups };
}

describe('/api/members', () => {
  it('requires auth', async () => {
    const { app } = setup();
    await request(app).get('/api/members').expect(401);
  });

  it('lists customers', async () => {
    const { agent } = setup();
    const api = await agent();
    const res = await api.get('/api/members').expect(200);
    expect(res.body).toMatchObject([{ id: 1, ...base }]);
  });

  it('gets one and 404s for unknown', async () => {
    const { agent } = setup();
    const api = await agent();
    await api.get('/api/members/1').expect(200);
    const res = await api.get('/api/members/99').expect(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('creates a member (email IS saved; state/pincode empty) and returns 201', async () => {
    const { agent, members } = setup();
    const api = await agent();
    const res = await api.post('/api/members').send({ ...body, email: 'sita@x.com' }).expect(201);
    expect(res.body).toMatchObject({ id: 2, name: 'Sita Rao', email: 'sita@x.com', state: '', pincode: '' });
    expect(members.rows).toHaveLength(2);
  });

  it('trims text and defaults optional fields', async () => {
    const { agent } = setup();
    const api = await agent();
    const res = await api.post('/api/members').send({ name: '  Amit ', landmark: ' Gate ' }).expect(201);
    expect(res.body).toMatchObject({ name: 'Amit', landmark: 'Gate', phone: '', phone1: '', email: '', city: '' });
  });

  it('validates: name and landmark required, phone 10 digits, email format', async () => {
    const { agent } = setup();
    const api = await agent();
    const res = await api.post('/api/members').send({ name: '', landmark: '', phone: '123', email: 'nope' }).expect(422);
    const paths = res.body.error.details.map((d: { path: string }) => d.path);
    expect(paths).toEqual(expect.arrayContaining(['body.name', 'body.landmark', 'body.phone', 'body.email']));
  });

  it('updates a member and 404s for unknown', async () => {
    const { agent } = setup();
    const api = await agent();
    const res = await api.put('/api/members/1').send(body).expect(200);
    expect(res.body).toMatchObject({ id: 1, name: 'Sita Rao', city: 'Khanapur' });
    await api.put('/api/members/99').send(body).expect(404);
  });

  it('deletes a member and drops their group memberships', async () => {
    const { agent, members, groups } = setup();
    const api = await agent();
    await api.delete('/api/members/1').expect(204);
    expect(members.rows).toHaveLength(0);
    expect(groups.pairs).toHaveLength(0);
    await api.delete('/api/members/1').expect(404);
  });

  it('rejects a non-numeric id with 422', async () => {
    const { agent } = setup();
    const api = await agent();
    await api.get('/api/members/abc').expect(422);
  });
});
