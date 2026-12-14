import { z } from 'zod';
import { EMPLOYEE_ROLES } from '../../core/roles.js';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');

/** Login names: letters, digits and . _ @ + - (no spaces), so an email address also works. */
export const USERNAME_RE = /^[A-Za-z0-9._@+-]{3,150}$/;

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
  /** App login. Absent = leave as it is; '' = remove it. */
  loginRole: z.enum(['', ...EMPLOYEE_ROLES]).optional(),
  loginUsername: z.string().trim().max(150).optional(),
  /** '' = keep the current password. 8..72 bytes (bcrypt limit). */
  loginPassword: z
    .string()
    .refine((v) => v === '' || v.length >= 8, 'Password must be at least 8 characters')
    .refine((v) => Buffer.byteLength(v, 'utf8') <= 72, 'Password is too long')
    .optional(),
}).superRefine((v, ctx) => {
  if (v.loginRole && !USERNAME_RE.test(v.loginUsername ?? '')) {
    ctx.addIssue({ code: 'custom', path: ['loginUsername'], message: 'Username: 3 or more letters, digits or . _ @ + - (no spaces)' });
  }
});
export type EmployeeBody = z.infer<typeof employeeSchema>;

export const employeeListQuery = z.object({ from: isoDate.optional(), to: isoDate.optional() });

export const employeeDocParams = z.object({
  id: z.coerce.number().int().positive(),
  doc: z.enum(['pan', 'licence']),
});
