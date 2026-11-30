/** `date` is the creation date (YYYY-MM-DD). */
export interface Group { id: number; name: string; description: string; date: string }
export type GroupInput = Pick<Group, 'name' | 'description'>;
