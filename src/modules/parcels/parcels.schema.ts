import { z } from 'zod';
import { createPagination } from '../../core/pagination.js';
import { toDbNumber } from '../../core/convert.js';
import type { PARCEL_SORT_KEYS } from './parcels.types.js';
import { splitSlots, joinSlots } from './parcels.slots.js';

/** Sort key -> trusted SQL expression (money columns are varchar, so sorted numerically). */
export const PARCEL_SORT_COLUMNS = {
  id: 'parcel_id',
  date: 'parcel_date',
  material: 'material',
  noOfPackage: 'no_of_package',
  weight: 'weight',
  consignorName: 'from_full_name',
  consigneeName: 'to_full_name',
  consignorAddress: 'from_address',
  toCity: 'to_place_name',
  total: 'CAST(total_amount AS DECIMAL(12,2))',
  statusOfAmount: 'status_of_amount',
} as const satisfies Record<(typeof PARCEL_SORT_KEYS)[number], string>;

export const parcelPagination = createPagination({
  columns: PARCEL_SORT_COLUMNS,
  defaultSort: 'id',
  defaultDir: 'desc',
  defaultLimit: 25,
  maxLimit: 100,
});

export const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD')
  .refine((v) => {
    const d = new Date(`${v}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
  }, 'Invalid date');

const optionalDate = z.preprocess((v) => (v === '' ? undefined : v), isoDate.optional());

export const parcelListQuery = parcelPagination.schema.extend({
  from: optionalDate,
  to: optionalDate,
  search: z.string().trim().optional(),
  /** Managers only: `all` also lists the other managers' parcels (default: only their own). Admins ignore it. */
  scope: z.enum(['mine', 'all']).optional(),
});

const text = (max: number) => z.string().trim().max(max).default('');
const phone = z.string().trim().regex(/^(\d{10})?$/, 'Must be 10 digits').default('');
/** Column widths (after migrations/002): reject what would be truncated. */
const money = (maxChars: number) =>
  z.number().min(0).default(0).refine((v) => toDbNumber(v).length <= maxChars, `Too large (max ${maxChars} characters)`);

const slots = (max: number, label: string) =>
  z
    .string()
    .default('')
    .transform((v, ctx) => {
      if (v.split(',').length > 3) {
        ctx.addIssue({ code: 'custom', message: `${label} has at most 3 comma-separated slots` });
        return z.NEVER;
      }
      const joined = joinSlots(splitSlots(v));
      if (joined.length > max) {
        ctx.addIssue({ code: 'custom', message: `${label} is too long (max ${max} characters including commas)` });
        return z.NEVER;
      }
      return joined;
    });

export const parcelSchema = z.object({
  date: isoDate,
  consignorName: z.string().trim().min(1, 'Consignor name is required').max(50),
  consignorPhone: phone,
  consignorPhone1: phone,
  consignorAddress: text(100),
  fromCity: z.string().trim().max(30).default('Belgaum'),
  consigneeName: z.string().trim().min(1, 'Consignee name is required').max(50),
  consigneePhone: phone,
  consigneePhone1: phone,
  toCity: text(30),
  invoice: text(10),
  material: slots(100, 'Material'),
  noOfPackage: slots(30, 'No of packages'),
  description: text(100),
  weight: text(10),
  freight: money(10),
  hamali: money(10),
  crossAmount: money(10),
  otherCharges: money(10),
  amtPaid: money(10),
  statusOfAmount: z.union([z.literal(1), z.literal(2)]),
});

export type ParcelBody = z.infer<typeof parcelSchema>;
