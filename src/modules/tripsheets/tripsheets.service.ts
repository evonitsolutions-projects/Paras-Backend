import type { ServiceContext } from '../../container.js';
import { NotFoundError, ValidationError } from '../../core/errors.js';
import { pageResult, type Page } from '../../core/pagination.js';
import type { TripListQuery } from './tripsheets.schema.js';
import type { Parcel } from '../parcels/parcels.types.js';
import { packageCount } from '../parcels/parcels.slots.js';
import type { AssignInput, AssignResult, DriverOption, Trip, TripRowWithVehicle, Tripsheet, TripUpdateInput, TripWithParcel, VehicleTripTotal } from './tripsheets.types.js';

export interface TripsheetsService {
  list(q: TripListQuery): Promise<Page<Tripsheet>>;
  /** view_tripsheet: one row per vehicle with any tripsheet row, all-time totals. */
  vehicleTotals(): Promise<VehicleTripTotal[]>;
  byVehicle(vehicleId: number, from?: string, to?: string): Promise<{ vehicleId: number; from: string; to: string; rows: TripWithParcel[] }>;
  /** Trips (rows grouped by vehicle + assigned date), newest date first. Default range: the last 7 days ending today; max 31 days. */
  trips(from?: string, to?: string): Promise<{ from: string; to: string; trips: Trip[] }>;
  /** Replaces the shared fields of one trip. 404 when the vehicle has no rows on that date. */
  updateTrip(input: TripUpdateInput): Promise<Trip>;
  unassigned(): Promise<Parcel[]>;
  /** Drivers offered on the trip form (position Driver, or a driver login). */
  drivers(search?: string): Promise<DriverOption[]>;
  /** Employees by name; `position` keeps only those whose position or department starts with it (e.g. "hamal"). */
  employees(search?: string, position?: string): Promise<DriverOption[]>;
  assign(input: AssignInput): Promise<AssignResult>;
  cancel(id: number): Promise<{ parcelId: number }>;
}

const today = () => new Date().toISOString().slice(0, 10);
const DAY_MS = 86_400_000;
const addDays = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
const spanDays = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS) + 1;
export const MAX_TRIP_RANGE_DAYS = 31;
export const DEFAULT_TRIP_RANGE_DAYS = 7;

function groupTrips(rows: TripRowWithVehicle[]): Trip[] {
  const out = new Map<string, Trip>();
  for (const r of rows) {
    const key = `${r.vehicleId}|${r.assignedDate}`;
    let t = out.get(key);
    if (!t) {
      t = {
        vehicleId: r.vehicleId, vehicleNo: r.vehicleNo, assignedDate: r.assignedDate, driverName: r.driverName, hamali1: r.hamali1,
        hamali2: r.hamali2, diesel: r.diesel, toll: r.toll, hamaliCharge: r.hamaliCharge, totalPackages: 0, totalAmount: 0, parcels: [],
      };
      out.set(key, t);
    }
    const packages = packageCount(r.parcel.noOfPackage);
    t.totalPackages += packages;
    t.totalAmount += r.parcel.total;
    t.parcels.push({
      tripsheetId: r.id, lrNo: r.parcel.id, date: r.parcel.date, consignor: r.parcel.consignorName, consignee: r.parcel.consigneeName,
      fromCity: r.parcel.fromCity, toCity: r.parcel.toCity, material: r.parcel.material, packages, total: r.parcel.total,
      amtPaid: r.parcel.amtPaid, amtPending: r.parcel.amtPending, statusOfAmount: r.parcel.statusOfAmount,
    });
  }
  return [...out.values()];
}

export function createTripsheetsService(ctx: ServiceContext): TripsheetsService {
  const repo = ctx.repos.tripsheets;
  return {
    async list(q) {
      const { rows, total } = await repo.list(q);
      return pageResult(rows, total, q);
    },

    async vehicleTotals() {
      const out = new Map<number, VehicleTripTotal>();
      for (const r of await repo.vehicleTripRows()) {
        const cur = out.get(r.vehicleId) ?? {
          vehicleId: r.vehicleId, vehicleNo: r.vehicleNo, type: r.type, ownerMobile: r.ownerMobile, totalPackages: 0, totalAmount: 0,
        };
        cur.totalPackages += packageCount(r.noOfPackage);
        cur.totalAmount += r.total;
        out.set(r.vehicleId, cur);
      }
      return [...out.values()].sort((a, b) => a.vehicleId - b.vehicleId);
    },

    async byVehicle(vehicleId, from = today(), to = today()) {
      if (from > to) throw new ValidationError('From date is after to date', [{ path: 'query.from', message: 'Must not be after "to"' }]);
      return { vehicleId, from, to, rows: await repo.byVehicle(vehicleId, from, to) };
    },

    async trips(from, to) {
      const end = to ?? today();
      const start = from ?? addDays(end, -(DEFAULT_TRIP_RANGE_DAYS - 1));
      if (start > end) throw new ValidationError('From date is after to date', [{ path: 'query.from', message: 'Must not be after "to"' }]);
      if (spanDays(start, end) > MAX_TRIP_RANGE_DAYS) {
        throw new ValidationError(`Date range is too long (max ${MAX_TRIP_RANGE_DAYS} days)`, [{ path: 'query.to', message: `At most ${MAX_TRIP_RANGE_DAYS} days after "from"` }]);
      }
      return { from: start, to: end, trips: groupTrips(await repo.tripsInRange(start, end)) };
    },

    async updateTrip(input) {
      if ((await repo.updateTrip(input)) === 0) throw new NotFoundError('Trip not found');
      const trip = groupTrips(await repo.tripsInRange(input.assignedDate, input.assignedDate)).find((t) => t.vehicleId === input.vehicleId);
      if (!trip) throw new NotFoundError('Trip not found');
      return trip;
    },

    unassigned: () => repo.unassignedParcels(),
    drivers: (search) => repo.drivers(search),
    employees: (search, position) => repo.employees(search, position),

    async assign(input) {
      if (!(await repo.vehicleExists(input.vehicleId))) throw new NotFoundError('Vehicle not found');
      return repo.assign(input);
    },

    async cancel(id) {
      const parcelId = await repo.cancel(id);
      if (parcelId === null) throw new NotFoundError('Tripsheet entry not found');
      return { parcelId };
    },
  };
}
