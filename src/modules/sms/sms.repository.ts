import type { Db } from '../../core/db.js';
import type { NewSmsLog, ParcelPhones, SmsBatch, SmsLog, SmsNumber, SmsType } from './sms.types.js';

export interface SmsRepository {
  list(type?: SmsType): Promise<SmsLog[]>;
  batches(type: 'all' | 'specific'): Promise<SmsBatch[]>;
  numbers(type: 'all' | 'specific', date: string): Promise<SmsNumber[]>;
  groupExists(groupId: number): Promise<boolean>;
  /** Read-only: phones of customers in one group (customer_group_member JOIN add_customer), blanks removed. */
  groupPhones(groupId: number): Promise<string[]>;
  /** Same, across every group. */
  allGroupPhones(): Promise<string[]>;
  parcelPhones(parcelIds: number[]): Promise<ParcelPhones[]>;
  /** One transaction; all rows share the timestamp given on each row. */
  insertMany(rows: NewSmsLog[]): Promise<void>;
}

interface Row { id: number; from_phone: string; to_phone: string; grp_id: number | null; parcel_id: number | null; sms: string; date: string; type: string; grp_name: string | null }

const toDto = (r: Row): SmsLog => ({
  id: r.id,
  fromPhone: r.from_phone,
  toPhone: r.to_phone,
  groupId: r.grp_id,
  groupName: r.grp_name ?? '',
  parcelId: r.parcel_id,
  sms: r.sms,
  date: r.date,
  type: r.type as SmsType,
});

const clean = (rows: { phone: string | null }[]) => rows.map((r) => (r.phone ?? '').trim()).filter(Boolean);

export function createMySqlSmsRepository(db: Db): SmsRepository {
  return {
    async list(type) {
      const base = `SELECT s.id, s.from_phone, s.to_phone, s.grp_id, s.parcel_id, s.sms, s.date, s.type, g.grp_name
        FROM sent_sms s LEFT JOIN create_group g ON g.id = s.grp_id`;
      const rows = type
        ? await db.query<Row>(`${base} WHERE s.type = ? ORDER BY s.date, s.id`, [type])
        : await db.query<Row>(`${base} ORDER BY s.date, s.id`);
      return rows.map(toDto);
    },
    async batches(type) {
      const rows = await db.query<{ date: string; sms: string; n: number | string }>(
        'SELECT date, MIN(sms) AS sms, COUNT(*) AS n FROM sent_sms WHERE type = ? GROUP BY date ORDER BY date DESC',
        [type],
      );
      return rows.map((r) => ({ date: r.date, sms: r.sms, count: Number(r.n) }));
    },
    async numbers(type, date) {
      const rows = await db.query<{ from_phone: string; to_phone: string }>(
        'SELECT from_phone, to_phone FROM sent_sms WHERE type = ? AND date = ? ORDER BY id',
        [type, date],
      );
      return rows.map((r) => ({ fromPhone: r.from_phone, toPhone: r.to_phone }));
    },
    async groupExists(groupId) {
      return (await db.query('SELECT 1 AS x FROM create_group WHERE id = ? LIMIT 1', [groupId])).length > 0;
    },
    async groupPhones(groupId) {
      return clean(
        await db.query<{ phone: string }>(
          `SELECT c.cust_phone AS phone FROM customer_group_member m
           JOIN add_customer c ON c.id = m.customer_id WHERE m.group_id = ? GROUP BY c.cust_phone ORDER BY MIN(c.id)`,
          [groupId],
        ),
      );
    },
    async allGroupPhones() {
      return clean(
        await db.query<{ phone: string }>(
          `SELECT c.cust_phone AS phone FROM customer_group_member m
           JOIN add_customer c ON c.id = m.customer_id GROUP BY c.cust_phone ORDER BY MIN(c.id)`,
        ),
      );
    },
    async parcelPhones(parcelIds) {
      if (!parcelIds.length) return [];
      const rows = await db.query<{ parcel_id: number; from_phone: string; to_phone: string }>(
        'SELECT parcel_id, from_phone, to_phone FROM parcel WHERE parcel_id IN (?) ORDER BY parcel_id',
        [parcelIds],
      );
      return rows.map((r) => ({ parcelId: r.parcel_id, fromPhone: r.from_phone, toPhone: r.to_phone }));
    },
    async insertMany(rows) {
      await db.tx(async (q) => {
        for (const r of rows) {
          await q.exec(
            'INSERT INTO sent_sms (from_phone, to_phone, grp_id, parcel_id, sms, date, type) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [r.fromPhone, r.toPhone, r.groupId, r.parcelId, r.sms, r.date, r.type],
          );
        }
      });
    },
  };
}
