import { z } from 'zod';

/** department.dept_name is varchar(50). */
export const departmentSchema = z.object({ name: z.string().trim().min(1, 'Required').max(50) });
export type DepartmentBody = z.infer<typeof departmentSchema>;
