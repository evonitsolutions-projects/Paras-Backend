/** The legacy form adds a hard-coded Rs.10 service charge to every total. */
export const FIXED_CHARGE = 10;

const round2 = (v: number) => Math.round(v * 100) / 100;

export interface Charges { freight: number; hamali: number; crossAmount: number; otherCharges: number }

/** total = freight + hamali + cross amount + other charges + 10. */
export const calcParcelTotal = (c: Charges): number =>
  round2(c.freight + c.hamali + c.crossAmount + c.otherCharges + FIXED_CHARGE);

/** amt_pending = total - amt_paid (negative when overpaid). */
export const calcAmtPending = (total: number, amtPaid: number): number => round2(total - amtPaid);
