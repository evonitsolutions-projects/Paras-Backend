import { z } from 'zod';

/** POST /api/auth/login. `username` is accepted as an alias for `email` (frontend form field). */
export const loginSchema = z
  .object({
    email: z.string().trim().min(1).max(150).optional(),
    username: z.string().trim().min(1).max(150).optional(),
    password: z.string().min(1, 'Password is required').max(200),
  })
  .refine((v) => v.email || v.username, { message: 'Email is required', path: ['email'] })
  .transform((v) => ({ email: (v.email ?? v.username) as string, password: v.password }));

export type LoginInput = z.output<typeof loginSchema>;
