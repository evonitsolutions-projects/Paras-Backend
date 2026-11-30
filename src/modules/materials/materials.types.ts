export interface Material { id: number; name: string }
export type MaterialInput = Omit<Material, 'id'>;
