import { z } from 'zod';

/** add_material.material_name is varchar(50). */
export const materialSchema = z.object({ name: z.string().trim().min(1, 'Required').max(50) });
export type MaterialBody = z.infer<typeof materialSchema>;
