import { z } from 'zod';

const phone = z.string().trim().regex(/^\d{10}$/, 'Must be 10 digits').or(z.literal('')).default('');
const email = z
  .string()
  .trim()
  .max(40)
  .refine((v) => v === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Invalid email')
  .default('');

/** add_customer columns: cust_name 100, cust_landmark 30, cust_city 30, email 40, phones 10. */
export const memberSchema = z.object({
  name: z.string().trim().min(1, 'Required').max(100),
  phone,
  phone1: phone,
  email,
  landmark: z.string().trim().min(1, 'Required').max(30),
  city: z.string().trim().max(30).default(''),
});
export type MemberBody = z.infer<typeof memberSchema>;
