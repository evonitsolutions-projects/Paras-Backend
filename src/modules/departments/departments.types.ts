export interface Department { id: number; name: string }
export type DepartmentInput = Omit<Department, 'id'>;
