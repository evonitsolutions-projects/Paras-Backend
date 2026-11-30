export interface Position { id: number; name: string; perDaySalary: number }
export type PositionInput = Omit<Position, 'id'>;
