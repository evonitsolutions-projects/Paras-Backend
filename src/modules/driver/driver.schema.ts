import { z } from 'zod';
import { idSchema } from '../../core/http.js';
import { isoDate } from '../parcels/parcels.schema.js';

const optionalDate = z.preprocess((v) => (v === '' ? undefined : v), isoDate.optional());

export const driverRangeQuery = z.object({
  from: optionalDate,
  to: optionalDate,
  status: z.enum(['all', 'pending', 'done']).default('all'),
});
export type DriverRangeQuery = z.infer<typeof driverRangeQuery>;

export const parcelParams = z.object({ id: idSchema });
export const paymentParams = z.object({ id: idSchema });

/** Multipart fields arrive as strings, so the amount is coerced. */
export const paymentSchema = z.object({
  mode: z.enum(['cash', 'upi']),
  amount: z.coerce.number().positive('Enter the amount received').max(9_999_999),
  transactionNo: z.preprocess(
    (v) => (typeof v === 'string' ? v.trim() : v),
    z.string().max(60, 'Transaction number is too long').optional(),
  ),
});
export type PaymentBody = z.infer<typeof paymentSchema>;
