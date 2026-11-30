import { z } from 'zod';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');

/** Used for JSON and multipart bodies (multipart values arrive as strings, hence coerce). */
export const employeeSchema = z.object({
  fname: z.string().trim().min(1, 'Required').max(20),
  lname: z.string().trim().min(1, 'Required').max(30),
  address: z.string().trim().min(1, 'Required').max(50),
  email: z.union([z.literal(''), z.string().trim().email().max(300)]).default(''),
  dob: isoDate,
  contactNumber: z.union([z.literal(''), z.string().trim().regex(/^[0-9]{10}$/, 'Must be 10 digits')]).default(''),
  joinDate: isoDate,
  monthlySalary: z.coerce.number().min(0).max(99999999),
  departmentId: z.coerce.number().int().positive(),
  positionId: z.coerce.number().int().positive(),
});
export type EmployeeBody = z.infer<typeof employeeSchema>;

export const employeeListQuery = z.object({ from: isoDate.optional(), to: isoDate.optional() });

export const employeeDocParams = z.object({
  id: z.coerce.number().int().positive(),
  doc: z.enum(['pan', 'licence']),
});
