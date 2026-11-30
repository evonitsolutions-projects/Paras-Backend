import { toNumber } from '../../core/convert.js';
import type { Tripsheet } from './tripsheets.types.js';

/** Aliased columns of add_tripsheet (alias `at`), safe to join next to parcel columns. */
export const TRIP_COLUMNS =
  'at.id AS trip_id, at.fk_vehicle_id, at.fk_parcel_id, at.assigned_date, at.driverName, at.hamali1, at.hamali2, ' +
  'at.diesel, at.toll, at.hamali_charge';

export interface TripRow {
  trip_id: number;
  fk_vehicle_id: number;
  fk_parcel_id: number;
  assigned_date: string | null;
  driverName: string | null;
  hamali1: string | null;
  hamali2: string | null;
  diesel: string | null;
  toll: string | null;
  hamali_charge: string | null;
}

export function toTripsheet(r: TripRow): Tripsheet {
  return {
    id: Number(r.trip_id),
    vehicleId: Number(r.fk_vehicle_id),
    parcelId: Number(r.fk_parcel_id),
    assignedDate: (r.assigned_date ?? '').slice(0, 10),
    driverName: (r.driverName ?? '').trim(),
    hamali1: r.hamali1 ?? '',
    hamali2: r.hamali2 ?? '',
    diesel: toNumber(r.diesel),
    toll: toNumber(r.toll),
    hamaliCharge: toNumber(r.hamali_charge),
  };
}
