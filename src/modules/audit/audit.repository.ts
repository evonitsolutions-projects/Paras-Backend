import type { Db } from '../../core/db.js';
import type { AuditActor, AuditEntry, AuditListQuery, AuditRecordInput, StampRow } from './audit.types.js';

export interface AuditRepository {
  insert(input: AuditRecordInput): Promise<void>;
  list(q: AuditListQuery): Promise<{ rows: AuditEntry[]; total: number }>;
  /** Everyone who has a log entry, for the admin's "which manager" filter. */
  actors(): Promise<AuditActor[]>;
  /** Ids of the records of `entity` this actor created. */
  createdIds(entity: string, actorId: number): Promise<number[]>;
  /** The latest create and the latest update of every record of `entity`. */
  stamps(entity: string): Promise<StampRow[]>;
}

interface Row {
  id: number;
  at: Date | string;
  actor_id: number;
  actor_name: string;
  actor_role: string;
  action: AuditEntry['action'];
  entity: string;
  entity_id: number | null;
  summary: string;
  details: string | null;
}

const pad = (n: number) => String(n).padStart(2, '0');
const stamp = (v: Date | string) =>
  v instanceof Date ? `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())} ${pad(v.getHours())}:${pad(v.getMinutes())}:${pad(v.getSeconds())}` : v;

function toEntry(r: Row): AuditEntry {
  let details: AuditEntry['details'] = null;
  if (r.details) {
    try { details = JSON.parse(r.details) as AuditEntry['details']; } catch { details = null; }
  }
  return {
    id: Number(r.id), at: stamp(r.at), actorId: r.actor_id, actorName: r.actor_name, actorRole: r.actor_role,
    action: r.action, entity: r.entity, entityId: r.entity_id, summary: r.summary, details,
  };
}

export function createMySqlAuditRepository(db: Db): AuditRepository {
  return {
    async insert(i) {
      const details = i.before === undefined && i.after === undefined ? null : JSON.stringify({ before: i.before, after: i.after });
      await db.exec(
        'INSERT INTO audit_log (actor_id, actor_name, actor_role, action, entity, entity_id, summary, details) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [i.actor.id, i.actor.email, i.actor.role, i.action, i.entity, i.entityId ?? null, i.summary.slice(0, 255), details],
      );
    },

    async list(q) {
      const where: string[] = [];
      const params: (string | number)[] = [];
      if (q.actorId !== undefined) { where.push('actor_id = ?'); params.push(q.actorId); }
      if (q.entity) { where.push('entity = ?'); params.push(q.entity); }
      if (q.action) { where.push('action = ?'); params.push(q.action); }
      if (q.from) { where.push('at >= ?'); params.push(`${q.from} 00:00:00`); }
      if (q.to) { where.push('at <= ?'); params.push(`${q.to} 23:59:59`); }
      const sql = where.length ? `WHERE ${where.join(' AND ')}` : '';
      const rows = await db.query<Row>(
        `SELECT id, at, actor_id, actor_name, actor_role, action, entity, entity_id, summary, details FROM audit_log ${sql} ORDER BY id DESC LIMIT ? OFFSET ?`,
        [...params, q.limit, (q.page - 1) * q.limit],
      );
      const [count] = await db.query<{ n: number }>(`SELECT COUNT(*) AS n FROM audit_log ${sql}`, params);
      return { rows: rows.map(toEntry), total: Number(count?.n ?? 0) };
    },

    async actors() {
      const rows = await db.query<{ actor_id: number; actor_name: string }>(
        'SELECT actor_id, MAX(actor_name) AS actor_name FROM audit_log GROUP BY actor_id ORDER BY actor_name',
      );
      return rows.map((r) => ({ id: r.actor_id, name: r.actor_name }));
    },

    async createdIds(entity, actorId) {
      const rows = await db.query<{ entity_id: number }>(
        "SELECT entity_id FROM audit_log WHERE entity = ? AND action = 'create' AND actor_id = ? AND entity_id IS NOT NULL",
        [entity, actorId],
      );
      return rows.map((r) => r.entity_id);
    },

    async stamps(entity) {
      const rows = await db.query<{ entity_id: number; action: 'create' | 'update'; actor_name: string; at: Date | string }>(
        `SELECT a.entity_id, a.action, a.actor_name, a.at FROM audit_log a
           JOIN (SELECT MAX(id) AS id FROM audit_log WHERE entity = ? AND action IN ('create', 'update') AND entity_id IS NOT NULL GROUP BY entity_id, action) m ON m.id = a.id`,
        [entity],
      );
      return rows.map((r) => ({ entityId: r.entity_id, action: r.action, actorName: r.actor_name, at: stamp(r.at) }));
    },
  };
}
