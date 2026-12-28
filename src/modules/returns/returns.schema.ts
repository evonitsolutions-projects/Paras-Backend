import { z } from 'zod';
import { RETURN_REASONS } from '../driver/driver.types.js';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
const emptyToUndefined = (v: unknown) => (v === '' ? undefined : v);

export const returnsListQuery = z.object({
  from: z.preprocess(emptyToUndefined, isoDate.optional()),
  to: z.preprocess(emptyToUndefined, isoDate.optional()),
  driverId: z.preprocess(emptyToUndefined, z.coerce.number().int().positive().optional()),
  reason: z.preprocess(emptyToUndefined, z.enum(RETURN_REASONS).optional()),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
