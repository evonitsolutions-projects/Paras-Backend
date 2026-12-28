import { z } from 'zod';
import { toDbNumber } from '../../core/convert.js';
import { createPagination, type PageQuery } from '../../core/pagination.js';
import { idSchema } from '../../core/http.js';
import { isoDate } from '../parcels/parcels.schema.js';

const money = (label: string) =>
  z.number().min(0).refine((v) => toDbNumber(v).length <= 10, `${label} is too large (max 10 characters)`);

export const assignSchema = z.object({
  vehicleId: idSchema,
  parcelIds: z.array(idSchema).min(1, 'Please select at least one parcel').max(500),
  assignedDate: isoDate,
  driverName: z.string().trim().min(1, 'Driver name is required').max(30),
  hamali1: z.string().trim().max(30).default(''),
  hamali2: z.string().trim().max(30).default(''),
  diesel: money('Diesel'),
  toll: money('Toll').default(0),
  hamaliCharge: money('Hamali charge'),
});
export type AssignBody = z.infer<typeof assignSchema>;

const optionalDate = z.preprocess((v) => (v === '' ? undefined : v), isoDate.optional());

export const vehicleParams = z.object({ vehicleId: idSchema });
/** from/to default to today (view_vehicle_all_parcel opens on today..today). */
/** `?q=` on the driver / employee pickers: a name fragment typed by the user (empty = no filter). */
export const nameSearchQuery = z.object({ q: z.string().trim().max(60).optional() });
export type NameSearch = z.infer<typeof nameSearchQuery>;

/** Employee picker: the same `q` plus `position`, e.g. `hamal` lists the employees whose position or department starts with it. */
export const employeesQuery = nameSearchQuery.extend({ position: z.string().trim().max(40).optional() });
export type EmployeesQuery = z.infer<typeof employeesQuery>;

export const rangeQuery = z.object({ from: optionalDate, to: optionalDate });
export type RangeQuery = z.infer<typeof rangeQuery>;

/** API sort key -> trusted column. */
export const TRIP_SORT_COLUMNS = {
  id: 'at.id',
  assignedDate: 'at.assigned_date',
  vehicleId: 'at.fk_vehicle_id',
  parcelId: 'at.fk_parcel_id',
  driverName: 'at.driverName',
} as const;
export type TripSortKey = keyof typeof TRIP_SORT_COLUMNS;
export const tripPagination = createPagination({ columns: TRIP_SORT_COLUMNS, defaultSort: 'id', defaultDir: 'desc' });
export type TripListQuery = PageQuery<TripSortKey>;

/** GET /tripsheets/trips: from/to optional (default last 7 days ending today); max span 31 days is checked in the service. */
export const tripsQuery = rangeQuery;

/** PUT /tripsheets/trip: the same field rules as assignSchema; (vehicleId, assignedDate) picks the trip. */
export const tripUpdateSchema = assignSchema.pick({
  vehicleId: true, assignedDate: true, driverName: true, hamali1: true, hamali2: true, diesel: true, toll: true, hamaliCharge: true,
});
export type TripUpdateBody = z.infer<typeof tripUpdateSchema>;
