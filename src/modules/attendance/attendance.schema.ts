import { z } from 'zod';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
const status = z.coerce.number().pipe(z.union([z.literal(0), z.literal(1)]));

export const rangeQuery = z.object({ from: isoDate.optional(), to: isoDate.optional() });
export type RangeQuery = z.infer<typeof rangeQuery>;

export const addAttendanceSchema = z.object({
  /** Optional; the PHP only ever marks today, so anything else is rejected. */
  date: isoDate.optional(),
  entries: z
    .array(z.object({ employeeId: z.coerce.number().int().positive(), status }))
    .min(1, 'At least one entry is required')
    .refine((e) => new Set(e.map((x) => x.employeeId)).size === e.length, 'Duplicate employee in entries'),
});
export type AddAttendanceBody = z.infer<typeof addAttendanceSchema>;

export const employeeIdParams = z.object({ employeeId: z.coerce.number().int().positive() });
