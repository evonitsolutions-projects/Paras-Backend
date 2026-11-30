import { z } from 'zod';
import { idSchema } from '../../core/http.js';
import { isoDate } from '../parcels/parcels.schema.js';

const range = {
  from: isoDate,
  to: isoDate,
};
const ordered = (v: { from: string; to: string }) => v.from <= v.to;
const orderedMsg = { message: 'From date must not be after to date', path: ['from'] };

export const rangeQuery = z.object(range).refine(ordered, orderedMsg);

/** Repeated `places=A&places=B` (a lone value is accepted too); order is the grouping order. */
const places = z
  .preprocess((v) => (v === undefined ? [] : Array.isArray(v) ? v : [v]), z.array(z.string().trim().min(1).max(30)).min(1, 'Choose at least one destination').max(100));

export const tripDetailParams = z.object({ vehicleId: idSchema });
export const destinationQuery = z.object({ ...range, places }).refine(ordered, orderedMsg);
export const nameRangeQuery = z.object({ name: z.string().trim().min(1, 'Name is required').max(50), ...range }).refine(ordered, orderedMsg);

export type RangeQuery = z.infer<typeof rangeQuery>;
export type DestinationQuery = z.infer<typeof destinationQuery>;
export type NameRangeQuery = z.infer<typeof nameRangeQuery>;
