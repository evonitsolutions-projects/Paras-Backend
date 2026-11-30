import type { ServiceContext } from '../../container.js';
import { NotFoundError, ValidationError } from '../../core/errors.js';
import { pageResult, type Page } from '../../core/pagination.js';
import type { TripListQuery } from './tripsheets.schema.js';
import type { Parcel } from '../parcels/parcels.types.js';
import { packageCount } from '../parcels/parcels.slots.js';
import type { AssignInput, AssignResult, Tripsheet, TripWithParcel, VehicleTripTotal } from './tripsheets.types.js';

export interface TripsheetsService {
  list(q: TripListQuery): Promise<Page<Tripsheet>>;
  /** view_tripsheet: one row per vehicle with any tripsheet row, all-time totals. */
  vehicleTotals(): Promise<VehicleTripTotal[]>;
  byVehicle(vehicleId: number, from?: string, to?: string): Promise<{ vehicleId: number; from: string; to: string; rows: TripWithParcel[] }>;
  unassigned(): Promise<Parcel[]>;
  assign(input: AssignInput): Promise<AssignResult>;
  cancel(id: number): Promise<{ parcelId: number }>;
}

const today = () => new Date().toISOString().slice(0, 10);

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

    unassigned: () => repo.unassignedParcels(),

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
