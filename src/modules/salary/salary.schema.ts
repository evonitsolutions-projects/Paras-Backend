import { z } from 'zod';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');

const rangeShape = {
  employeeId: z.coerce.number().int().positive(),
  from: isoDate,
  to: isoDate,
};
const ordered = (v: { from: string; to: string }) => v.from <= v.to;
const orderedMsg = { message: '"to" must not be before "from"', path: ['to'] };

export const calculateQuery = z.object(rangeShape).refine(ordered, orderedMsg);
/** `total` from the client is accepted (frontend sends it) but ignored: the server recomputes. */
export const giveSalarySchema = z.object({ ...rangeShape, total: z.coerce.number().optional() }).refine(ordered, orderedMsg);
export type GiveSalaryBody = z.infer<typeof giveSalarySchema>;
export type CalculateQuery = z.infer<typeof calculateQuery>;

export const salaryListQuery = z.object({ from: isoDate.optional(), to: isoDate.optional() });
export type SalaryListQuery = z.infer<typeof salaryListQuery>;
