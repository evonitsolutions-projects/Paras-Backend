import type { ServiceContext } from '../../container.js';
import { NotFoundError } from '../../core/errors.js';
import { packageCount } from '../parcels/parcels.slots.js';
import type { Parcel } from '../parcels/parcels.types.js';
import type {
  CrossReport, DayBookDetail, DayBookSummary, DestinationReport, IndividualReport, LineAmounts, NewDestinationReport,
  TripDetail, TripLine, TripLineRow, VehicleTripSummary,
} from './reports.types.js';

export interface ReportsService {
  /** `ids` narrows the book to those parcels (a manager's own); leave it out for everything. */
  dayBook(from: string, to: string, ids?: number[]): Promise<DayBookSummary>;
  dayBookParcels(from: string, to: string, ids?: number[]): Promise<DayBookDetail>;
  tripsheetSummaries(from: string, to: string): Promise<{ from: string; to: string; rows: VehicleTripSummary[] }>;
  tripDetail(vehicleId: number, from: string, to: string): Promise<TripDetail>;
  individual(name: string, from: string, to: string): Promise<IndividualReport>;
  destination(places: string[], from: string, to: string): Promise<DestinationReport>;
  newDestination(places: string[], from: string, to: string): Promise<NewDestinationReport>;
  cross(name: string, from: string, to: string): Promise<CrossReport>;
  crossExport(name: string, from: string, to: string): Promise<{ filename: string; html: string }>;
}

/** Tripsheet-style reports: status 1 is To Pay, anything else is Paid. */
export const lineAmounts = (p: Parcel): LineAmounts =>
  p.statusOfAmount === 1 ? { paid: 0, toPay: p.total, status: 'To Pay' } : { paid: p.total, toPay: 0, status: 'Paid' };

/** new_destination1 Act-Amt: total less cross amount and the hard-coded 10. */
export const actAmt = (p: Parcel): number => p.total - (p.crossAmount + 10);

const sum = <T>(rows: T[], f: (r: T) => number) => rows.reduce((s, r) => s + f(r), 0);
const toLine = (r: TripLineRow): TripLine => ({ trip: r.trip, parcel: r.parcel, ...lineAmounts(r.parcel) });

const esc = (v: string | number) =>
  String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function createReportsService(ctx: ServiceContext): ReportsService {
  const repo = ctx.repos.reports;

  async function individual(name: string, from: string, to: string): Promise<IndividualReport> {
    const rows = await repo.parcelsByConsignor(name, from, to);
    return {
      name, from, to, rows,
      totals: {
        parcels: rows.length,
        packages: sum(rows, (p) => packageCount(p.noOfPackage)),
        amount: sum(rows, (p) => p.total),
        paid: sum(rows.filter((p) => p.statusOfAmount === 2), (p) => p.total),
        toPay: sum(rows.filter((p) => p.statusOfAmount === 1), (p) => p.total),
      },
    };
  }

  async function cross(name: string, from: string, to: string): Promise<CrossReport> {
    const rows = await repo.parcelsByConsignor(name, from, to);
    return { name, from, to, rows, total: sum(rows, (p) => p.crossAmount) };
  }

  return {
    async dayBook(from, to, ids) {
      const rows = await repo.parcelsInRange(from, to, ids);
      return {
        from, to,
        totalParcels: rows.length,
        totalPackages: sum(rows, (p) => packageCount(p.noOfPackage)),
        totalAmount: sum(rows, (p) => p.total),
      };
    },

    async dayBookParcels(from, to, ids) {
      const rows = await repo.parcelsInRange(from, to, ids);
      return {
        from, to, rows,
        totals: { count: rows.length, packages: sum(rows, (p) => packageCount(p.noOfPackage)), amount: sum(rows, (p) => p.total) },
      };
    },

    async tripsheetSummaries(from, to) {
      const lines = await repo.tripLines({ from, to });
      const byVehicle = new Map<number, VehicleTripSummary>();
      for (const l of lines) {
        const cur = byVehicle.get(l.trip.vehicleId) ?? { vehicleId: l.trip.vehicleId, vehicleNo: l.vehicleNo, totalParcels: 0, totalAmount: 0, date: '' };
        cur.totalParcels += 1;
        cur.totalAmount += l.parcel.total;
        if (l.trip.assignedDate > cur.date) cur.date = l.trip.assignedDate;
        byVehicle.set(l.trip.vehicleId, cur);
      }
      return { from, to, rows: [...byVehicle.values()].sort((a, b) => a.vehicleId - b.vehicleId) };
    },

    async tripDetail(vehicleId, from, to) {
      const vehicle = await repo.vehicleById(vehicleId);
      if (!vehicle) throw new NotFoundError('Vehicle not found');
      const lines = (await repo.tripLines({ from, to, vehicleId })).map(toLine);
      const last = lines.at(-1)?.trip;
      const header = {
        vehicleNo: vehicle.vehicleNo, owner: vehicle.ownerName, driver: last?.driverName ?? '', hamali1: last?.hamali1 ?? '',
        hamali2: last?.hamali2 ?? '', diesel: last?.diesel ?? 0, toll: last?.toll ?? 0, hamaliCharge: last?.hamaliCharge ?? 0,
      };
      const crossTotal = sum(lines, (l) => l.parcel.crossAmount);
      const toPayTotal = sum(lines, (l) => l.toPay);
      const total = sum(lines, (l) => l.parcel.total);
      const hamaliDiesel = header.hamaliCharge + header.diesel;
      return {
        from, to, header, lines, crossTotal, toPayTotal, paidTotal: total - toPayTotal, total, hamaliDiesel,
        crossToll: crossTotal + header.toll,
        mainTotal: total - (hamaliDiesel + crossTotal + header.toll),
      };
    },

    individual,
    cross,

    async destination(places, from, to) {
      const all = (await repo.tripLines({ from, to, places })).map(toLine);
      return { from, to, places, lines: places.flatMap((place) => all.filter((l) => l.parcel.toCity === place)) };
    },

    async newDestination(places, from, to) {
      const all = await repo.parcelsByDestination(places, from, to);
      const rows = places
        .flatMap((place) => all.filter((p) => p.toCity === place))
        .map((parcel) => ({ parcel, actAmt: actAmt(parcel), ...lineAmounts(parcel) }));
      return {
        from, to, places, rows,
        totals: { cross: sum(rows, (r) => r.parcel.crossAmount), act: sum(rows, (r) => r.actAmt), paid: sum(rows, (r) => r.paid), toPay: sum(rows, (r) => r.toPay) },
      };
    },

    /** cross_report "Excel": an HTML table with an .xls name and ms-excel content type, as the PHP page does. */
    async crossExport(name, from, to) {
      const r = await cross(name, from, to);
      const head = ['C.ID', 'Invoice No', 'Parcel Date', 'Cust.Name', 'From', 'Consignee.Name', 'TO', 'cross Amount'];
      const body = r.rows
        .map((p) => `<tr>${[p.id, p.invoice, p.date, p.consignorName, p.fromCity, p.consigneeName, p.toCity, p.crossAmount].map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`)
        .join('');
      const html =
        '<html><head><meta charset="utf-8" /></head><body><table border="1">' +
        `<thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${body}` +
        `<tr><th colspan="4">From : ${esc(from)}</th><th colspan="4">To : ${esc(to)}</th></tr>` +
        `<tr><th colspan="8">Total Amount: Rs. ${esc(r.total)}</th></tr></tbody></table></body></html>`;
      return { filename: 'cross report.xls', html };
    },
  };
}
