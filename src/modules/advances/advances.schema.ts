import { z } from 'zod';

export const advanceSchema = z.object({
  employeeId: z.coerce.number().int().positive(),
  // advance_salry.amount is varchar(6)
  amount: z.coerce.number().positive().max(999999),
  purpose: z.string().trim().min(1, 'Required').max(150),
});
export type AdvanceBody = z.infer<typeof advanceSchema>;

export const advanceListQuery = z.object({
  status: z.coerce.number().pipe(z.union([z.literal(0), z.literal(1)])).optional(),
});
export type AdvanceListQuery = z.infer<typeof advanceListQuery>;

export const acceptParams = z.object({ employeeId: z.coerce.number().int().positive() });
