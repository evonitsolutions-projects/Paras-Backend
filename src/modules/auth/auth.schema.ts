import { z } from 'zod';

/** POST /api/auth/login. `username` is accepted as an alias for `email` (frontend form field). */
export const loginSchema = z
  .object({
    email: z.string().trim().min(1).max(150).optional(),
    username: z.string().trim().min(1).max(150).optional(),
    password: z.string().min(1, 'Password is required').max(200),
  })
  .refine((v) => v.email || v.username, { message: 'Username is required', path: ['email'] })
  .transform((v) => ({ email: (v.email ?? v.username) as string, password: v.password }));

export type LoginInput = z.output<typeof loginSchema>;

/** POST /api/auth/change-password. The new password must be 8-200 characters and differ from the current one. */
export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required').max(200),
    newPassword: z.string().min(8, 'New password must be at least 8 characters').max(200, 'New password is too long'),
  })
  .refine((v) => v.currentPassword !== v.newPassword, {
    message: 'New password must be different from the current password',
    path: ['newPassword'],
  });

export type ChangePasswordInput = z.output<typeof changePasswordSchema>;
