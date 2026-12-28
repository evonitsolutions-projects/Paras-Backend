import type { AuditRepository } from '../../../src/modules/audit/audit.repository.js';
import type { AuditEntry } from '../../../src/modules/audit/audit.types.js';

export function createMemoryAuditRepository(): AuditRepository & { rows: AuditEntry[] } {
  const rows: AuditEntry[] = [];
  return {
    rows,
    async insert(i) {
      rows.push({
        id: rows.length + 1, at: '2024-05-01 10:00:00', actorId: i.actor.id, actorName: i.actor.email, actorRole: i.actor.role,
        action: i.action, entity: i.entity, entityId: i.entityId ?? null, summary: i.summary,
        details: i.before === undefined && i.after === undefined ? null : { before: i.before, after: i.after },
      });
    },
    async list(q) {
      const all = rows
        .filter((r) => (q.actorId === undefined || r.actorId === q.actorId) && (!q.entity || r.entity === q.entity) && (!q.action || r.action === q.action))
        .sort((a, b) => b.id - a.id);
      return { rows: all.slice((q.page - 1) * q.limit, q.page * q.limit), total: all.length };
    },
    async actors() {
      return [...new Map(rows.map((r) => [r.actorId, { id: r.actorId, name: r.actorName }])).values()];
    },
    async stamps(entity) {
      const out = new Map<string, { entityId: number; action: 'create' | 'update'; actorName: string; at: string }>();
      for (const r of rows) {
        if (r.entity !== entity || r.entityId === null || (r.action !== 'create' && r.action !== 'update')) continue;
        out.set(`${r.entityId}:${r.action}`, { entityId: r.entityId, action: r.action, actorName: r.actorName, at: r.at });
      }
      return [...out.values()];
    },
    async createdIds(entity, actorId) {
      return rows.filter((r) => r.entity === entity && r.action === 'create' && r.actorId === actorId && r.entityId !== null).map((r) => r.entityId as number);
    },
  };
}
