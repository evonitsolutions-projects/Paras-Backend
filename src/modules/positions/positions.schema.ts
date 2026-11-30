import { z } from 'zod';

/** position.position_name varchar(50); per_day_salary is varchar(10) in the DB but a number in the API. */
export const positionSchema = z.object({
  name: z.string().trim().min(1, 'Required').max(50),
  perDaySalary: z.coerce.number({ error: 'Must be a number' }).min(0).max(9_999_999),
});
export type PositionBody = z.infer<typeof positionSchema>;
