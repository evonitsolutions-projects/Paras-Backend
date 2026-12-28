export const AUDIT_ACTIONS = ['login', 'create', 'update', 'delete'] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

/** One logged change. `details` holds the record as it was (`before`) and as it became (`after`), when there is one. */
export interface AuditEntry {
  id: number;
  at: string;
  actorId: number;
  actorName: string;
  actorRole: string;
  action: AuditAction;
  entity: string;
  entityId: number | null;
  summary: string;
  details: { before?: unknown; after?: unknown } | null;
}

export interface AuditRecordInput {
  actor: { id: number; email: string; role: string };
  action: AuditAction;
  entity: string;
  entityId?: number | null;
  summary: string;
  before?: unknown;
  after?: unknown;
}

export interface AuditListQuery {
  actorId?: number | undefined;
  entity?: string | undefined;
  action?: AuditAction | undefined;
  from?: string | undefined;
  to?: string | undefined;
  page: number;
  limit: number;
}

export interface AuditActor {
  id: number;
  name: string;
}

/** Who added a shared record (city, member, material) and who changed it last. Empty when no manager did. */
export interface Stamp {
  addedBy: string;
  updatedBy: string;
  updatedAt: string;
}

export interface StampRow {
  entityId: number;
  action: 'create' | 'update';
  actorName: string;
  at: string;
}
