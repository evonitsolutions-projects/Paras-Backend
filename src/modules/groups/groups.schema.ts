import { z } from 'zod';
import { idSchema } from '../../core/http.js';

const name = z.string().trim().min(1, 'Required').max(150);
const description = z.string().trim().max(300);

/** create_group: description optional on create (PHP), required on edit (PHP update form). */
export const createGroupSchema = z.object({ name, description: description.default('') });
export const updateGroupSchema = z.object({ name, description: description.min(1, 'Required') });
export const addMembersSchema = z.object({ customerIds: z.array(idSchema).min(1, 'Select at least one customer').max(5000) });
export const memberParams = z.object({ id: idSchema, customerId: idSchema });

export type GroupBody = z.infer<typeof createGroupSchema>;
export type AddMembersBody = z.infer<typeof addMembersSchema>;
