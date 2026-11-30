import { z } from 'zod';

export const lookupQuery = z.object({ q: z.string().trim().max(100).default('') });
export type LookupQuery = z.infer<typeof lookupQuery>;
