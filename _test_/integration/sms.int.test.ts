import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db, Queryable } from '../../src/core/db.js';
import { createIntegrationDb, inRolledBackTx, RUN_DB_TESTS } from '../helpers/db.js';

/** Db view over a transaction: nested tx() just reuses it, so everything rolls back at the end. */
const asDb = (q: Queryable): Db => ({ ...q, tx: (fn) => fn(q), close: async () => undefined });

import { createMySqlSmsRepository } from '../../src/modules/sms/sms.repository.js';

describe.skipIf(!RUN_DB_TESTS)('sms repository (MySQL)', () => {
  let db: Db;
  beforeAll(() => { db = createIntegrationDb(); });
  afterAll(async () => { await db.close(); });

  it('reads group member phones (customer_group_member) and logs sends', async () => {
    await inRolledBackTx(db, async (q) => {
      const grp = (await q.exec("INSERT INTO create_group (grp_name, description, date) VALUES ('INT', '', '2025-01-01')")).insertId;
      const c1 = (await q.exec("INSERT INTO add_customer (cust_name, cust_phone, cust_phone1, email, cust_landmark, cust_city, cust_state, cust_pincode) VALUES ('A','9111111111','','','','','','')")).insertId;
      const c2 = (await q.exec("INSERT INTO add_customer (cust_name, cust_phone, cust_phone1, email, cust_landmark, cust_city, cust_state, cust_pincode) VALUES ('B','','','','','','','')")).insertId;
      await q.exec('INSERT INTO customer_group_member (group_id, customer_id) VALUES (?, ?), (?, ?)', [grp, c1, grp, c2]);
      const repo = createMySqlSmsRepository(asDb(q));
      expect(await repo.groupExists(grp)).toBe(true);
      expect(await repo.groupPhones(grp)).toEqual(['9111111111']);
      expect(await repo.allGroupPhones()).toContain('9111111111');
      const date = '2031-05-05 10:00:00';
      await repo.insertMany([
        { fromPhone: '', toPhone: '9111111111', groupId: grp, parcelId: null, sms: 'hi', date, type: 'group' },
        { fromPhone: '', toPhone: '9222222222', groupId: null, parcelId: null, sms: 'hi', date, type: 'all' },
      ]);
      expect((await repo.list('group')).find((r) => r.date === date)).toMatchObject({ groupName: 'INT', toPhone: '9111111111' });
      expect(await repo.batches('all')).toContainEqual({ date, sms: 'hi', count: 1 });
      expect(await repo.numbers('all', date)).toEqual([{ fromPhone: '', toPhone: '9222222222' }]);
      expect(await repo.parcelPhones([])).toEqual([]);
    });
  });
});
