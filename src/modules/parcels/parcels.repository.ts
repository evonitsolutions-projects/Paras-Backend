import type { Db } from '../../core/db.js';
import { toDbNumber } from '../../core/convert.js';
import { PARCEL_COLUMNS, toParcel, type ParcelRow } from './parcels.mapper.js';
import { parcelPagination } from './parcels.schema.js';
import type { Parcel, ParcelListQuery, ParcelWrite } from './parcels.types.js';

export interface ParcelsRepository {
  list(q: ParcelListQuery): Promise<{ rows: Parcel[]; total: number }>;
  findById(id: number): Promise<Parcel | null>;
  insert(data: ParcelWrite): Promise<number>;
  /** Does not touch parcel_status. false when the parcel does not exist. */
  update(id: number, data: ParcelWrite): Promise<boolean>;
  /** Cascade (group links, sms rows, tripsheet rows, then the parcel) in one transaction. false when missing. */
  remove(id: number): Promise<boolean>;
}

const escapeLike = (term: string) => term.replace(/[\\%_]/g, (c) => `\\${c}`);

type Param = string | number[];

/** parcel_server.php: a non-empty search ignores the date range; otherwise from/to filter parcel_date. */
function whereClause(q: ParcelListQuery): { sql: string; params: Param[] } {
  const parts: string[] = [];
  const params: Param[] = [];
  const search = q.search?.trim();
  if (search) {
    const like = `%${escapeLike(search)}%`;
    parts.push(
      '(CAST(parcel_id AS CHAR) LIKE ? OR material LIKE ? OR from_full_name LIKE ? OR to_full_name LIKE ? ' +
        'OR from_address LIKE ? OR to_place_name LIKE ?)',
    );
    params.push(like, like, like, like, like, like);
  } else {
    if (q.from) { parts.push('parcel_date >= ?'); params.push(q.from); }
    if (q.to) { parts.push('parcel_date <= ?'); params.push(q.to); }
  }
  // A manager's own parcels only; an empty list matches nothing.
  if (q.ids) { parts.push(q.ids.length ? 'parcel_id IN (?)' : '1 = 0'); if (q.ids.length) params.push(q.ids); }
  return { sql: parts.length ? `WHERE ${parts.join(' AND ')}` : '', params };
}

const WRITE_COLUMNS = [
  'from_place_name', 'from_full_name', 'from_phone', 'from_phone1', 'from_address', 'to_place_name', 'to_full_name',
  'to_phone', 'to_phone1', 'to_address', 'parcel_date', 'material', 'no_of_package', 'description', 'weight',
  'freight_charges', 'hamali', 'stationary', 'cross_amount', 'other_charges', 'total_amount', 'amt_pending', 'amt_paid',
  'status_of_amount', 'invoice', 'isPaid',
] as const;

function writeValues(d: ParcelWrite): (string | number)[] {
  return [
    d.fromCity, d.consignorName, d.consignorPhone, d.consignorPhone1, d.consignorAddress, d.toCity, d.consigneeName,
    d.consigneePhone, d.consigneePhone1, d.toCity, d.date, d.material, d.noOfPackage, d.description, d.weight,
    toDbNumber(d.freight), toDbNumber(d.hamali), '', toDbNumber(d.crossAmount), toDbNumber(d.otherCharges),
    toDbNumber(d.total), toDbNumber(d.amtPending), toDbNumber(d.amtPaid), String(d.statusOfAmount), d.invoice,
    d.statusOfAmount === 2 ? 1 : 0,
  ];
}

export function createMySqlParcelsRepository(db: Db): ParcelsRepository {
  return {
    async list(q) {
      const where = whereClause(q);
      const { limit, offset, orderBy } = parcelPagination.toSql(q);
      const rows = await db.query<ParcelRow>(
        `SELECT ${PARCEL_COLUMNS} FROM parcel ${where.sql} ORDER BY ${orderBy}, parcel_id DESC LIMIT ? OFFSET ?`,
        [...where.params, limit, offset],
      );
      const [count] = await db.query<{ n: number }>(`SELECT COUNT(*) AS n FROM parcel ${where.sql}`, where.params);
      return { rows: rows.map(toParcel), total: Number(count?.n ?? 0) };
    },

    async findById(id) {
      const [row] = await db.query<ParcelRow>(`SELECT ${PARCEL_COLUMNS} FROM parcel WHERE parcel_id = ?`, [id]);
      return row ? toParcel(row) : null;
    },

    async insert(d) {
      // Columns the legacy form never fills get explicit values (strict SQL mode has no defaults for them).
      const cols = [...WRITE_COLUMNS, 'parcel_status', 'unloading', 'isLoaded', 'balance', 'CompletionDate', 'isOnline'];
      const values = [...writeValues(d), '1', '', 0, '0', d.date, 1];
      const res = await db.exec(
        `INSERT INTO parcel (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
        values,
      );
      return res.insertId;
    },

    async update(id, d) {
      const res = await db.exec(
        `UPDATE parcel SET ${WRITE_COLUMNS.map((c) => `${c} = ?`).join(', ')} WHERE parcel_id = ?`,
        [...writeValues(d), id],
      );
      return res.affectedRows > 0;
    },

    async remove(id) {
      return db.tx(async (q) => {
        await q.exec('DELETE FROM add_cust_in_grp WHERE parcel_id = ?', [id]);
        await q.exec('DELETE FROM sent_sms WHERE parcel_id = ?', [id]);
        await q.exec('DELETE FROM add_tripsheet WHERE fk_parcel_id = ?', [id]);
        const res = await q.exec('DELETE FROM parcel WHERE parcel_id = ?', [id]);
        return res.affectedRows > 0;
      });
    },
  };
}
