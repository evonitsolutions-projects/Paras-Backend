import type { ServiceContext } from '../../container.js';
import { NotFoundError, ValidationError } from '../../core/errors.js';
import { createSmsGateway, type SmsGateway } from './sms.gateway.js';
import type { SendBody } from './sms.schema.js';
import type { NewSmsLog, SendResult, SmsBatch, SmsLog, SmsNumber, SmsType } from './sms.types.js';

export interface SmsService {
  /** Logs one sent_sms row per recipient (same timestamp); additionally calls the gateway when enabled. */
  send(body: SendBody): Promise<SendResult>;
  list(type?: SmsType): Promise<SmsLog[]>;
  batches(type: 'all' | 'specific'): Promise<SmsBatch[]>;
  numbers(type: 'all' | 'specific', date: string): Promise<SmsNumber[]>;
}

const pad = (n: number) => String(n).padStart(2, '0');
const stamp = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

export interface SmsServiceOptions {
  now?: () => Date;
  gateway?: SmsGateway;
}

export function createSmsService(ctx: ServiceContext, opts: SmsServiceOptions = {}): SmsService {
  const repo = ctx.repos.sms;
  const now = opts.now ?? (() => new Date());
  const gateway = opts.gateway ?? createSmsGateway(ctx.env);

  return {
    async send({ target, message, parcelIds }) {
      const date = stamp(now());
      const base = { sms: message, date };
      let rows: NewSmsLog[];
      if (target === 'specific') {
        const parcels = await repo.parcelPhones(parcelIds ?? []);
        rows = parcels.map((p) => ({ ...base, fromPhone: p.fromPhone, toPhone: p.toPhone, groupId: null, parcelId: p.parcelId, type: 'specific' as const }));
        if (!rows.length) throw new ValidationError('No matching parcels', [{ path: 'parcelIds', message: 'No matching parcels' }]);
      } else if (target === 'all') {
        const phones = [...new Set(await repo.allGroupPhones())];
        rows = phones.map((toPhone) => ({ ...base, fromPhone: '', toPhone, groupId: null, parcelId: null, type: 'all' as const }));
      } else {
        if (!(await repo.groupExists(target))) throw new NotFoundError('Group not found');
        const phones = [...new Set(await repo.groupPhones(target))];
        rows = phones.map((toPhone) => ({ ...base, fromPhone: '', toPhone, groupId: target, parcelId: null, type: 'group' as const }));
      }
      if (!rows.length) throw new ValidationError('No customers found to send to', [{ path: 'target', message: 'No customers found' }]);

      await repo.insertMany(rows);

      let delivered = 0;
      let failed = 0;
      if (gateway.enabled) {
        for (const r of rows) {
          try {
            await gateway.send(r.toPhone, message);
            delivered++;
          } catch (err) {
            failed++;
            ctx.logger.warn({ err, to: r.toPhone }, 'SMS gateway send failed');
          }
        }
      }
      return { sent: rows.length, delivered, failed, gatewayEnabled: gateway.enabled };
    },
    list: (type) => repo.list(type),
    batches: (type) => repo.batches(type),
    numbers: (type, date) => repo.numbers(type, date),
  };
}
