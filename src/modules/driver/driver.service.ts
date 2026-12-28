import fs from 'node:fs';
import type { ServiceContext } from '../../container.js';
import { ForbiddenError, NotFoundError, ValidationError } from '../../core/errors.js';
import { localYmd } from '../../core/dates.js';
import { resolveUploadPath } from '../../core/upload.js';
import { toParcel } from '../parcels/parcels.mapper.js';
import { toNumber } from '../../core/convert.js';
import { driverKey } from './driver.repository.js';
import type { PaymentBody, ReturnBody } from './driver.schema.js';
import type {
  DriverDashboard, DriverEmployee, ReturnRecord, DriverParcel, DriverParcelDetail, DriverParcelRow, DriverPayment, DriverPaymentRecord, DriverProfile, DriverStop, DriverTrip,
} from './driver.types.js';

export interface DriverService {
  profile(loginId: number): Promise<DriverProfile>;
  dashboard(loginId: number): Promise<DriverDashboard>;
  parcels(loginId: number, q: { from?: string | undefined; to?: string | undefined; status: 'all' | 'pending' | 'done' }): Promise<DriverParcel[]>;
  parcel(loginId: number, parcelId: number): Promise<DriverParcelDetail>;
  /** Records cash or UPI received for a parcel. `screenshot` is the stored file name when one was uploaded. */
  collect(loginId: number, parcelId: number, body: PaymentBody, screenshot: string | null): Promise<DriverPayment>;
  /** The driver brings the parcel back: logged with the reason, taken off the trip and made assignable again. */
  returnParcel(loginId: number, parcelId: number, body: ReturnBody): Promise<ReturnRecord>;
  /** Absolute path of a payment screenshot the driver (or an admin) may read. */
  screenshotPath(user: { id: number; role: string }, paymentId: number): Promise<string>;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

function shiftDays(ymd: string, days: number): string {
  const d = new Date(`${ymd}T00:00:00`);
  d.setDate(d.getDate() + days);
  return localYmd(d);
}

const toPaymentDto = (p: DriverPaymentRecord): DriverPayment => ({
  id: p.id,
  parcelId: p.parcelId,
  mode: p.mode,
  amount: p.amount,
  transactionNo: p.transactionNo ?? '',
  hasScreenshot: Boolean(p.screenshot),
  createdAt: p.createdAt,
});

/** Groups parcels of one date by vehicle into trips with their route (destination cities). */
function buildTrips(list: DriverParcel[], date: string): DriverTrip[] {
  const byVehicle = new Map<string, DriverParcel[]>();
  for (const p of list.filter((x) => x.assignedDate === date)) {
    const rows = byVehicle.get(p.vehicleNo) ?? [];
    rows.push(p);
    byVehicle.set(p.vehicleNo, rows);
  }
  return [...byVehicle.entries()].map(([vehicleNo, rows]) => {
    const stops = new Map<string, DriverStop>();
    for (const p of [...rows].sort((a, b) => a.id - b.id)) {
      const city = p.toCity.trim() || 'Unknown';
      const s = stops.get(city) ?? { city, parcels: 0, due: 0 };
      s.parcels += 1;
      s.due = round2(s.due + p.due);
      stops.set(city, s);
    }
    return {
      date,
      vehicleNo,
      parcels: rows.length,
      delivered: rows.filter((p) => p.paid).length,
      dueAmount: round2(rows.reduce((n, p) => n + p.due, 0)),
      route: [...stops.values()],
      hamali: rows[0]?.hamali ?? [],
      hamaliCharge: rows[0]?.hamaliCharge ?? 0,
    };
  });
}

function toDriverParcel(r: DriverParcelRow): DriverParcel {
  const p = toParcel(r);
  const collected = round2(toNumber(r.collected));
  // To Pay (status 1): the whole total is due less what the driver collected. Paid (status 2): nothing is due.
  const due = p.statusOfAmount === 1 ? Math.max(0, round2(p.total - collected)) : 0;
  const assigned = r.assigned_date instanceof Date ? localYmd(r.assigned_date) : String(r.assigned_date ?? '').slice(0, 10);
  return {
    id: p.id,
    date: p.date,
    assignedDate: assigned,
    vehicleNo: r.vehicle_no ?? '',
    consignorName: p.consignorName,
    consigneeName: p.consigneeName,
    consigneePhone: p.consigneePhone,
    consigneePhone1: p.consigneePhone1,
    toCity: p.toCity,
    toAddress: (r.to_address ?? '').trim(),
    hamali: [r.hamali1, r.hamali2].map((n) => (n ?? '').trim()).filter(Boolean),
    hamaliCharge: round2(toNumber(r.hamali_charge)),
    material: p.material,
    noOfPackage: p.noOfPackage,
    total: p.total,
    collected,
    due,
    paid: due === 0,
  };
}

export function createDriverService(ctx: ServiceContext): DriverService {
  const repo = ctx.repos.driver;

  async function employee(loginId: number): Promise<DriverEmployee> {
    const e = await repo.findEmployee(loginId);
    if (!e) throw new ForbiddenError('This account is not linked to an employee. Contact the administrator.', 'NO_EMPLOYEE');
    return e;
  }
  const keyOf = (e: DriverEmployee) => driverKey(e.firstName, e.lastName);

  return {
    async profile(loginId) {
      const e = await employee(loginId);
      return {
        id: e.empId,
        name: `${e.firstName} ${e.lastName}`.trim(),
        username: e.username,
        phone: e.phone,
        email: e.email,
        address: e.address,
        joinDate: e.joinDate,
      };
    },

    async dashboard(loginId) {
      const e = await employee(loginId);
      const to = localYmd();
      const from = shiftDays(to, -6);
      const list = (await repo.parcels(keyOf(e), from, to)).map(toDriverParcel);
      const totals = await repo.totalsOn(e.empId, to);
      const delivered = list.filter((p) => p.paid).length;
      return {
        trips: buildTrips(list, to),
        from,
        to,
        parcels: list.length,
        delivered,
        pending: list.length - delivered,
        dueAmount: round2(list.reduce((s, p) => s + p.due, 0)),
        today: { cash: round2(totals.cash), upi: round2(totals.upi), total: round2(totals.cash + totals.upi), count: totals.count },
      };
    },

    async parcels(loginId, q) {
      const e = await employee(loginId);
      const to = q.to ?? localYmd();
      const from = q.from ?? shiftDays(to, -6);
      if (from > to) throw new ValidationError('Invalid date range', [{ path: 'from', message: 'From must not be after To' }]);
      if (new Date(to).getTime() - new Date(from).getTime() > 31 * 86_400_000) {
        throw new ValidationError('Date range too long', [{ path: 'from', message: 'Choose at most 31 days' }]);
      }
      const list = (await repo.parcels(keyOf(e), from, to)).map(toDriverParcel);
      return q.status === 'pending' ? list.filter((p) => !p.paid) : q.status === 'done' ? list.filter((p) => p.paid) : list;
    },

    async parcel(loginId, parcelId) {
      const e = await employee(loginId);
      const row = await repo.parcel(keyOf(e), parcelId);
      if (!row) throw new NotFoundError('This parcel is not on one of your trips');
      return { ...toDriverParcel(row), payments: (await repo.payments(parcelId)).map(toPaymentDto) };
    },

    async collect(loginId, parcelId, body, screenshot) {
      const e = await employee(loginId);
      const transactionNo = body.transactionNo ? body.transactionNo : null;
      if (body.mode === 'upi' && !transactionNo && !screenshot) {
        throw new ValidationError('Add the UPI transaction number or a screenshot', [
          { path: 'transactionNo', message: 'Enter the transaction number or attach a screenshot' },
        ]);
      }
      const amount = round2(body.amount);
      const res = await repo.record({
        empId: e.empId,
        driverKey: keyOf(e),
        parcelId,
        mode: body.mode,
        amount,
        transactionNo,
        screenshot: body.mode === 'upi' ? screenshot : null,
      });
      if (res.kind === 'not_found') throw new NotFoundError('This parcel is not on one of your trips');
      if (res.kind === 'overpay') {
        throw new ValidationError(res.due === 0 ? 'Nothing is due on this parcel' : `Amount is more than the ₹${res.due} due`, [
          { path: 'amount', message: res.due === 0 ? 'Nothing is due' : `At most ₹${res.due}` },
        ]);
      }
      return toPaymentDto(res.payment);
    },

    async returnParcel(loginId, parcelId, body) {
      const e = await employee(loginId);
      const res = await repo.returnParcel({
        empId: e.empId,
        driverKey: keyOf(e),
        driverName: `${e.firstName} ${e.lastName}`.trim(),
        parcelId,
        reason: body.reason,
        note: body.note ? body.note : null,
      });
      if (res.kind === 'not_found') throw new NotFoundError('This parcel is not on one of your trips');
      return res.record;
    },

    async screenshotPath(user, paymentId) {
      const p = await repo.findPayment(paymentId);
      if (!p || !p.screenshot) throw new NotFoundError('Screenshot not found');
      if (user.role !== 'admin') {
        const e = await employee(user.id);
        if (e.empId !== p.empId) throw new NotFoundError('Screenshot not found');
      }
      const full = resolveUploadPath(ctx.env.UPLOAD_DIR, 'payments', p.screenshot);
      if (!fs.existsSync(full)) throw new NotFoundError('Screenshot not found');
      return full;
    },
  };
}
