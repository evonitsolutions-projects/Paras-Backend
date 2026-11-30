import { z } from 'zod';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
const text = (max: number) => z.string().trim().min(1, 'Required').max(max);

/** Text part of the multipart body (files are validated separately). */
export const vehicleFieldsSchema = z.object({
  vehicleNo: text(20),
  chesisNo: text(100),
  ownerName: text(50),
  type: text(20),
  brand: text(50),
  mobile: z.string().trim().regex(/^[0-9]{10}$/, 'Must be 10 digits'),
  capacity: text(10),
  registerDate: isoDate,
  availableStatus: z.coerce.number().pipe(z.union([z.literal(1), z.literal(2)])),
  rcEx: isoDate,
  licenseEx: isoDate,
  insuranceEx: isoDate,
  pucEx: isoDate,
});
export type VehicleFieldsInput = z.infer<typeof vehicleFieldsSchema>;

export const vehicleListQuery = z.object({
  from: isoDate.optional(),
  to: isoDate.optional(),
  availableStatus: z.coerce.number().pipe(z.union([z.literal(1), z.literal(2)])).optional(),
});
export type VehicleListQuery = z.infer<typeof vehicleListQuery>;

export const vehicleTypeSchema = z.object({ name: z.string().trim().min(1, 'Required').max(20) });

export const docParams = z.object({
  id: z.coerce.number().int().positive(),
  doc: z.enum(['rcBook', 'license', 'insurance', 'puc']),
});
