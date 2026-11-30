import { ConflictError } from '../../core/errors.js';
import type { Db } from '../../core/db.js';
import type { Group, GroupInput } from './groups.types.js';

export interface GroupsRepository {
  list(): Promise<Group[]>;
  findById(id: number): Promise<Group | null>;
  create(input: GroupInput, date: string): Promise<number>;
  update(id: number, input: GroupInput): Promise<boolean>;
  /** Deletes the group and its memberships. */
  remove(id: number): Promise<boolean>;
  memberIds(groupId: number): Promise<number[]>;
  /** Adds the pairs not yet present; returns how many were added. */
  addMembers(groupId: number, customerIds: number[]): Promise<number>;
  removeMember(groupId: number, customerId: number): Promise<boolean>;
  /** Removes a customer from every group (called when the customer is deleted). */
  dropCustomer(customerId: number): Promise<void>;
}

interface Row { id: number; grp_name: string; description: string; date: string }
const toDto = (r: Row): Group => ({ id: r.id, name: r.grp_name, description: r.description, date: r.date });

/**
 * The legacy add_cust_in_grp table is parcel based (parcel_id NOT NULL FK) and cannot hold
 * (group, customer) pairs, so memberships live in this clean join table (migrations/002).
 */
export const MEMBER_TABLE = 'customer_group_member';

/** Maps the MySQL FK error of a blocked group delete to a 409 naming the real referencing table. */
export function mapGroupDeleteError(err: unknown): unknown {
  const e = err as { code?: string; sqlMessage?: string; message?: string };
  if (e?.code !== 'ER_ROW_IS_REFERENCED_2') return err;
  const msg = `${e.sqlMessage ?? ''} ${e.message ?? ''}`;
  if (/`sent_sms`|fk_grp_id_g/.test(msg)) return new ConflictError('Group has sent messages and cannot be deleted');
  // legacy add_cust_in_grp rows (parcel links) still reference the group
  return new ConflictError('Group is referenced by parcel group links');
}

export function createMySqlGroupsRepository(db: Db): GroupsRepository {
  return {
    async list() {
      return (await db.query<Row>('SELECT id, grp_name, description, `date` FROM create_group ORDER BY id DESC')).map(toDto);
    },
    async findById(id) {
      const rows = await db.query<Row>('SELECT id, grp_name, description, `date` FROM create_group WHERE id = ?', [id]);
      return rows[0] ? toDto(rows[0]) : null;
    },
    async create(i, date) {
      return (await db.exec('INSERT INTO create_group (grp_name, description, `date`) VALUES (?, ?, ?)', [i.name, i.description, date])).insertId;
    },
    async update(id, i) {
      return (await db.exec('UPDATE create_group SET grp_name = ?, description = ? WHERE id = ?', [i.name, i.description, id])).affectedRows > 0;
    },
    async remove(id) {
      try {
        return await db.tx(async (q) => {
          await q.exec(`DELETE FROM ${MEMBER_TABLE} WHERE group_id = ?`, [id]);
          return (await q.exec('DELETE FROM create_group WHERE id = ?', [id])).affectedRows > 0;
        });
      } catch (err) {
        throw mapGroupDeleteError(err);
      }
    },
    async memberIds(groupId) {
      const rows = await db.query<{ customer_id: number }>(`SELECT customer_id FROM ${MEMBER_TABLE} WHERE group_id = ? ORDER BY customer_id`, [groupId]);
      return rows.map((r) => r.customer_id);
    },
    async addMembers(groupId, customerIds) {
      return db.tx(async (q) => {
        let added = 0;
        for (const customerId of customerIds) {
          added += (await q.exec(`INSERT IGNORE INTO ${MEMBER_TABLE} (group_id, customer_id) VALUES (?, ?)`, [groupId, customerId])).affectedRows;
        }
        return added;
      });
    },
    async removeMember(groupId, customerId) {
      return (await db.exec(`DELETE FROM ${MEMBER_TABLE} WHERE group_id = ? AND customer_id = ?`, [groupId, customerId])).affectedRows > 0;
    },
    async dropCustomer(customerId) {
      await db.exec(`DELETE FROM ${MEMBER_TABLE} WHERE customer_id = ?`, [customerId]);
    },
  };
}
