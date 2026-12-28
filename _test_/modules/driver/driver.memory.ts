import { toNumber } from '../../../src/core/convert.js';
import { driverKey, type DriverRepository } from '../../../src/modules/driver/driver.repository.js';
import type { DriverEmployee, DriverParcelRow, DriverPaymentRecord, ReturnInput } from '../../../src/modules/driver/driver.types.js';

export interface MemoryTrip {
  driverName: string;
  assignedDate: string;
  vehicleNo?: string;
  parcelId: number;
  to?: string;
  toAddress?: string;
  consignee?: string;
  total: number;
  hamali1?: string;
  hamali2?: string;
  hamaliCharge?: number;
  /** 1 = To Pay, 2 = Paid */
  status?: 1 | 2;
}

export interface MemoryDriverDb {
  /** login id -> employee */
  employees: Map<number, DriverEmployee>;
  trips: MemoryTrip[];
  payments: DriverPaymentRecord[];
  /** parcel_id -> stored parcel money columns after payments */
  parcelState: Map<number, { amtPaid: string; amtPending: string; status: string; isPaid: number }>;
  /** Every return the driver repository logged. */
  returns: Array<ReturnInput & { id: number; returnedAt: string; collected: number }>;
  today: string;
}

export const makeEmployee = (over: Partial<DriverEmployee> = {}): DriverEmployee => ({
  empId: 10, firstName: 'Umesh', lastName: 'Patil', phone: '9000000001', email: 'umesh@example.test', address: 'Belgaum', joinDate: '2024-01-01', username: 'umesh', ...over,
});

export function createMemoryDriverDb(seed: Partial<MemoryDriverDb> = {}): MemoryDriverDb & { repo: DriverRepository } {
  const db: MemoryDriverDb = {
    employees: new Map(), trips: [], payments: [], returns: [], parcelState: new Map(), today: '2026-05-10', ...seed,
  };
  const row = (t: MemoryTrip): DriverParcelRow => {
    const st = db.parcelState.get(t.parcelId);
    const collected = db.payments.filter((p) => p.parcelId === t.parcelId).reduce((s, p) => s + p.amount, 0);
    return {
      parcel_id: t.parcelId, from_place_name: 'BGM', from_full_name: 'Sender', from_phone: '1', from_phone1: '', from_address: 'a',
      to_place_name: t.to ?? 'BAILUR', to_full_name: t.consignee ?? 'Shop', to_phone: '2', to_phone1: '', parcel_date: '2026-05-08',
      material: 'Rice', no_of_package: '3', description: '', weight: '10', freight_charges: String(t.total), hamali: '0', cross_amount: '0',
      other_charges: '0', total_amount: String(t.total), amt_pending: st?.amtPending ?? String(t.total), amt_paid: st?.amtPaid ?? '0',
      status_of_amount: st?.status ?? String(t.status ?? 1), parcel_status: '2', invoice: '',
      assigned_date: t.assignedDate, vehicle_no: t.vehicleNo ?? 'KA01', to_address: t.toAddress ?? 'Main road', collected,
      hamali1: t.hamali1 ?? '', hamali2: t.hamali2 ?? '', hamali_charge: String(t.hamaliCharge ?? 0),
    };
  };
  const mine = (key: string) => db.trips.filter((t) => driverKey(t.driverName, '') === key);
  const repo: DriverRepository = {
    async findEmployee(id) { return db.employees.get(id) ?? null; },
    async parcels(key, from, to) { return mine(key).filter((t) => t.assignedDate >= from && t.assignedDate <= to).map(row); },
    async parcel(key, id) { const t = mine(key).find((x) => x.parcelId === id); return t ? row(t) : null; },
    async payments(id) { return db.payments.filter((p) => p.parcelId === id); },
    async totalsOn(empId, date) {
      const list = db.payments.filter((p) => p.empId === empId && p.createdAt.slice(0, 10) === date);
      return { cash: list.filter((p) => p.mode === 'cash').reduce((s, p) => s + p.amount, 0), upi: list.filter((p) => p.mode === 'upi').reduce((s, p) => s + p.amount, 0), count: list.length };
    },
    async record(i) {
      const t = mine(i.driverKey).find((x) => x.parcelId === i.parcelId);
      if (!t) return { kind: 'not_found' };
      const r = row(t);
      const total = toNumber(r.total_amount);
      const collected = toNumber(r.collected);
      const due = Number(r.status_of_amount) === 1 ? Math.max(0, total - collected) : 0;
      if (i.amount > due + 0.001) return { kind: 'overpay', due };
      const payment: DriverPaymentRecord = {
        id: db.payments.length + 1, parcelId: i.parcelId, empId: i.empId, mode: i.mode, amount: i.amount,
        transactionNo: i.transactionNo, screenshot: i.screenshot, createdAt: `${db.today}T10:00:00.000Z`,
      };
      db.payments.push(payment);
      const now = collected + i.amount;
      const settled = now >= total - 0.001;
      db.parcelState.set(i.parcelId, { amtPaid: String(settled ? total : now), amtPending: String(settled ? 0 : total - now), status: settled ? '2' : '1', isPaid: settled ? 1 : 0 });
      return { kind: 'ok', payment };
    },
    async returnParcel(i) {
      const t = mine(i.driverKey).find((x) => x.parcelId === i.parcelId);
      if (!t) return { kind: 'not_found' };
      const collected = db.payments.filter((p) => p.parcelId === i.parcelId).reduce((s, p) => s + p.amount, 0);
      const returnedAt = `${db.today}T11:00:00.000Z`;
      const id = db.returns.length + 1;
      db.returns.push({ ...i, id, returnedAt, collected });
      db.trips = db.trips.filter((x) => x.parcelId !== i.parcelId);
      return { kind: 'ok', record: { id, parcelId: i.parcelId, reason: i.reason, note: i.note ?? '', returnedAt } };
    },
    async findPayment(id) { return db.payments.find((p) => p.id === id) ?? null; },
  };
  return Object.assign(db, { repo });
}
