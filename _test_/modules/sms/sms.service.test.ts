import { describe, expect, it } from 'vitest';
import { loadEnv } from '../../../src/config/env.js';
import { createContainer } from '../../../src/container.js';
import { NotFoundError, ValidationError } from '../../../src/core/errors.js';
import { createSmsGateway, type SmsGateway } from '../../../src/modules/sms/sms.gateway.js';
import { createSmsService } from '../../../src/modules/sms/sms.service.js';
import { testEnv } from '../../helpers/testApp.js';
import { createMemorySmsRepository, SMS_SEED } from './sms.memory.js';

const NOW = () => new Date(2026, 10, 21, 9, 5, 7);

function setup(gateway?: SmsGateway) {
  const repo = createMemorySmsRepository(SMS_SEED);
  const ctx = createContainer({ env: testEnv(), repos: { sms: repo } });
  return { repo, svc: createSmsService(ctx, { now: NOW, ...(gateway ? { gateway } : {}) }) };
}

describe('sms service', () => {
  it('group send logs one row per distinct non-blank customer phone', async () => {
    const { svc, repo } = setup();
    expect(await svc.send({ target: 1, message: 'Hi' })).toEqual({ sent: 2, delivered: 0, failed: 0, gatewayEnabled: false });
    expect(repo.rows.map((r) => [r.toPhone, r.type, r.groupId, r.date])).toEqual([
      ['9825012345', 'group', 1, '2026-11-21 09:05:07'],
      ['9898123456', 'group', 1, '2026-11-21 09:05:07'],
    ]);
  });

  it('"all" sends to every distinct customer in any group, group id null', async () => {
    const { svc, repo } = setup();
    expect((await svc.send({ target: 'all', message: 'Hi' })).sent).toBe(2);
    expect(repo.rows.every((r) => r.type === 'all' && r.groupId === null)).toBe(true);
  });

  it('"specific" logs ticked parcels with parcel id and both phones', async () => {
    const { svc, repo } = setup();
    await svc.send({ target: 'specific', message: 'Hi', parcelIds: [5, 99] });
    expect(repo.rows).toMatchObject([{ type: 'specific', parcelId: 5, fromPhone: '9000000001', toPhone: '9000000002', groupId: null }]);
    await expect(svc.send({ target: 'specific', message: 'Hi', parcelIds: [99] })).rejects.toBeInstanceOf(ValidationError);
  });

  it('unknown group 404; group without customers 422', async () => {
    const { svc } = setup();
    await expect(svc.send({ target: 7, message: 'x' })).rejects.toBeInstanceOf(NotFoundError);
    const repo = createMemorySmsRepository({ groups: [{ id: 3, name: 'E' }] });
    const s = createSmsService(createContainer({ env: testEnv(), repos: { sms: repo } }), { now: NOW });
    await expect(s.send({ target: 3, message: 'x' })).rejects.toBeInstanceOf(ValidationError);
  });

  it('gateway is called per recipient when enabled; failures are counted, logging still happens', async () => {
    const calls: string[] = [];
    const gateway: SmsGateway = {
      enabled: true,
      async send(to) {
        calls.push(to);
        if (to === '9898123456') throw new Error('boom');
      },
    };
    const { svc, repo } = setup(gateway);
    expect(await svc.send({ target: 1, message: 'Hi' })).toEqual({ sent: 2, delivered: 1, failed: 1, gatewayEnabled: true });
    expect(calls).toEqual(['9825012345', '9898123456']);
    expect(repo.rows).toHaveLength(2);
  });

  it('batches / numbers / list read the log', async () => {
    const { svc } = setup();
    await svc.send({ target: 'all', message: 'Hello' });
    expect(await svc.batches('all')).toEqual([{ date: '2026-11-21 09:05:07', sms: 'Hello', count: 2 }]);
    expect((await svc.numbers('all', '2026-11-21 09:05:07')).map((n) => n.toPhone)).toEqual(['9825012345', '9898123456']);
    expect(await svc.numbers('specific', '2026-11-21 09:05:07')).toEqual([]);
    expect(await svc.list('group')).toEqual([]);
    expect(await svc.list()).toHaveLength(2);
  });
});

describe('sms gateway adapter', () => {
  const on = { SMS_ENABLED: true, SMS_GATEWAY_URL: 'https://gw.example/send', SMS_AUTH_KEY: 'k', SMS_SENDER_ID: 'PARAS' };

  it('is off by default (env SMS_ENABLED unset)', () => {
    expect(createSmsGateway(loadEnv({ NODE_ENV: 'test', DB_NAME: 'x', JWT_SECRET: 't'.repeat(48) })).enabled).toBe(false);
    expect(createSmsGateway({ ...on, SMS_ENABLED: false }).enabled).toBe(false);
    expect(createSmsGateway({ ...on, SMS_GATEWAY_URL: undefined as unknown as string }).enabled).toBe(false);
  });

  it('posts the payload to the gateway URL and throws on a non-2xx', async () => {
    const seen: { url: string; body: string }[] = [];
    const gw = createSmsGateway(on, async (url, init) => {
      seen.push({ url, body: init.body });
      return { ok: seen.length < 2, status: seen.length < 2 ? 200 : 500 };
    });
    await gw.send('9825012345', 'Hi');
    expect(seen[0]?.url).toBe('https://gw.example/send');
    expect(JSON.parse(seen[0]!.body)).toEqual({ authKey: 'k', sender: 'PARAS', to: '9825012345', message: 'Hi' });
    await expect(gw.send('9825012345', 'Hi')).rejects.toThrow(/500/);
  });
});
