import type { AuditRepository } from './audit.repository.js';
import type { ServiceContext } from '../../container.js';
import { pageResult, type Page } from '../../core/pagination.js';
import type { AuditActor, AuditEntry, AuditListQuery, AuditRecordInput, Stamp } from './audit.types.js';

export interface AuditService {
  record(input: AuditRecordInput): Promise<void>;
  list(q: AuditListQuery): Promise<Page<AuditEntry>>;
  actors(): Promise<AuditActor[]>;
  createdIds(entity: string, actorId: number): Promise<number[]>;
  /** Adds `addedBy`, `updatedBy` and `updatedAt` to each row of `entity`, for the lists managers share. */
  withStamps<T extends { id: number }>(entity: string, rows: T[]): Promise<(T & Stamp)[]>;
}

/** Adds `addedBy`, `updatedBy` and `updatedAt` to rows of `entity` from the audit log. */
export async function withStamps<T extends { id: number }>(repo: AuditRepository, entity: string, rows: T[]): Promise<(T & Stamp)[]> {
  const added = new Map<number, string>();
  const changed = new Map<number, { by: string; at: string }>();
  for (const s of await repo.stamps(entity)) {
    if (s.action === 'create') added.set(s.entityId, s.actorName);
    else changed.set(s.entityId, { by: s.actorName, at: s.at });
  }
  return rows.map((r) => {
    const c = changed.get(r.id);
    return { ...r, addedBy: added.get(r.id) ?? '', updatedBy: c?.by ?? '', updatedAt: c?.at ?? '' };
  });
}

/** Only an admin sees who changed a record last; everyone else just sees who added it. */
export function visibleStamps<T extends Stamp>(rows: T[], role: string | undefined): T[] {
  if (role === 'admin') return rows;
  return rows.map(({ updatedBy: _by, updatedAt: _at, ...rest }) => ({ ...rest, updatedBy: '', updatedAt: '' }) as unknown as T);
}

export function createAuditService(ctx: ServiceContext): AuditService {
  const repo = ctx.repos.audit;
  return {
    record: (input) => repo.insert(input),
    async list(q) {
      const { rows, total } = await repo.list(q);
      return pageResult(rows, total, q);
    },
    actors: () => repo.actors(),
    createdIds: (entity, actorId) => repo.createdIds(entity, actorId),
    withStamps: (entity, rows) => withStamps(repo, entity, rows),
  };
}
