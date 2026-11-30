import { z } from 'zod';

/** city.city_name is varchar(30). */
export const citySchema = z.object({ name: z.string().trim().min(1, 'Required').max(30) });
export type CityBody = z.infer<typeof citySchema>;
