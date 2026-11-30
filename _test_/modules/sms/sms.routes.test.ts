import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { buildTestApp } from '../../helpers/testApp.js';
import { createMemorySmsRepository, SMS_SEED } from './sms.memory.js';

function app() {
  const repo = createMemorySmsRepository(SMS_SEED);
  return { repo, ...buildTestApp({ repos: { sms: repo } }) };
}

describe('sms routes', () => {
  it('requires authentication', async () => {
    const { app: a } = app();
    expect((await request(a).get('/api/sms')).status).toBe(401);
    expect((await request(a).post('/api/sms/send').send({})).status).toBe(401);
  });

  it('sends to a group (gateway off) and lists the log', async () => {
    const { agent, repo } = app();
    const api = await agent();
    const res = await api.post('/api/sms/send').send({ target: 1, message: 'Pay up' }).expect(201);
    expect(res.body).toEqual({ sent: 2, delivered: 0, failed: 0, gatewayEnabled: false });
    expect(repo.rows).toHaveLength(2);
    const list = (await api.get('/api/sms?type=group').expect(200)).body;
    expect(list).toHaveLength(2);
    expect(list[0]).toMatchObject({ groupId: 1, groupName: 'ROUTE 1', type: 'group', sms: 'Pay up' });
    expect((await api.get('/api/sms?type=all').expect(200)).body).toHaveLength(0);
  });

  it('send accepts "all" and "specific"', async () => {
    const { agent } = app();
    const api = await agent();
    expect((await api.post('/api/sms/send').send({ target: 'all', message: 'x' }).expect(201)).body.sent).toBe(2);
    expect((await api.post('/api/sms/send').send({ target: 'specific', message: 'x', parcelIds: [5] }).expect(201)).body.sent).toBe(1);
  });

  it('validates the send body', async () => {
    const { agent } = app();
    const api = await agent();
    await api.post('/api/sms/send').send({ target: 1, message: '' }).expect(422);
    await api.post('/api/sms/send').send({ target: 1, message: 'x'.repeat(301) }).expect(422);
    await api.post('/api/sms/send').send({ target: 'bogus', message: 'x' }).expect(422);
    await api.post('/api/sms/send').send({ target: 'specific', message: 'x' }).expect(422);
    await api.post('/api/sms/send').send({ target: 9, message: 'x' }).expect(404);
  });

  it('batches and numbers lists', async () => {
    const { agent, repo } = app();
    const api = await agent();
    await api.post('/api/sms/send').send({ target: 'all', message: 'Hello' }).expect(201);
    const date = repo.rows[0]!.date;
    const batches = (await api.get('/api/sms/batches?type=all').expect(200)).body;
    expect(batches).toEqual([{ date, sms: 'Hello', count: 2 }]);
    const nums = (await api.get(`/api/sms/numbers?type=all&date=${encodeURIComponent(date)}`).expect(200)).body;
    expect(nums).toHaveLength(2);
    expect(nums[0]).toHaveProperty('toPhone');
    expect((await api.get(`/api/sms/numbers?type=specific&date=${encodeURIComponent(date)}`).expect(200)).body).toEqual([]);
    await api.get('/api/sms/numbers?type=all').expect(422);
    await api.get('/api/sms/batches?type=group').expect(422);
  });
});
