import { z } from 'zod';
import { AUDIT_ACTIONS } from './audit.types.js';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
const emptyToUndefined = (v: unknown) => (v === '' ? undefined : v);

export const auditListQuery = z.object({
  actorId: z.preprocess(emptyToUndefined, z.coerce.number().int().positive().optional()),
  entity: z.preprocess(emptyToUndefined, z.string().max(30).optional()),
  action: z.preprocess(emptyToUndefined, z.enum(AUDIT_ACTIONS).optional()),
  from: z.preprocess(emptyToUndefined, isoDate.optional()),
  to: z.preprocess(emptyToUndefined, isoDate.optional()),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
