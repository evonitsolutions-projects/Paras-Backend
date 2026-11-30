/** advance_salry.status: 0 = not returned, 1 = returned. */
export type AdvanceStatus = 0 | 1;

export interface Advance {
  id: number;
  employeeId: number;
  employeeName: string;
  amount: number;
  purpose: string;
  date: string;
  status: AdvanceStatus;
}

export interface NewAdvance {
  employeeId: number;
  amount: number;
  purpose: string;
  date: string;
}
