import { z } from 'zod';

export const sendSchema = z
  .object({
    /** group id, 'all' (every group) or 'specific' (ticked parcels) */
    target: z.union([z.coerce.number().int().positive(), z.enum(['all', 'specific'])]),
    message: z.string().trim().min(1, 'Required').max(300),
    parcelIds: z.array(z.coerce.number().int().positive()).optional(),
  })
  .refine((v) => v.target !== 'specific' || (v.parcelIds?.length ?? 0) > 0, { message: 'Select at least one parcel', path: ['parcelIds'] });
export type SendBody = z.infer<typeof sendSchema>;

const type = z.enum(['all', 'group', 'specific']);
export const smsListQuery = z.object({ type: type.optional() });
export type SmsListQuery = z.infer<typeof smsListQuery>;

export const batchesQuery = z.object({ type: z.enum(['all', 'specific']).default('all') });
export const numbersQuery = z.object({
  type: z.enum(['all', 'specific']).default('all'),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}$/, 'Use YYYY-MM-DD HH:mm:ss').transform((s) => s.replace('T', ' ')),
});
