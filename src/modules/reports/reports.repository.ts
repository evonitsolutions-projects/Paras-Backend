import type { Db } from '../../core/db.js';
import { PARCEL_COLUMNS, parcelColumns, toParcel, type ParcelRow } from '../parcels/parcels.mapper.js';
import type { Parcel } from '../parcels/parcels.types.js';
import { toTripsheet, TRIP_COLUMNS, type TripRow } from '../tripsheets/tripsheets.mapper.js';
import type { ReportVehicle, TripLineRow } from './reports.types.js';

/** Read-only queries for the reports. Dates are inclusive ('YYYY-MM-DD'). */
export interface ReportsRepository {
  /** parcel_date in range, in id order. */
  parcelsInRange(from: string, to: string, ids?: number[]): Promise<Parcel[]>;
  /** Exact consignor name + parcel_date in range, in id order. */
  parcelsByConsignor(name: string, from: string, to: string): Promise<Parcel[]>;
  /** parcel_date in range and to_place_name in places (no tripsheet needed), in id order. */
  parcelsByDestination(places: string[], from: string, to: string): Promise<Parcel[]>;
  /** add_tripsheet x parcel x vehicle with assigned_date in range, optionally one vehicle / destinations, in tripsheet id order. */
  tripLines(f: { from: string; to: string; vehicleId?: number; places?: string[] }): Promise<TripLineRow[]>;
  vehicleById(id: number): Promise<ReportVehicle | null>;
}

export function createMySqlReportsRepository(db: Db): ReportsRepository {
  const parcels = async (where: string, params: (string | number[] | string[])[]) =>
    (await db.query<ParcelRow>(`SELECT ${PARCEL_COLUMNS} FROM parcel WHERE ${where} ORDER BY parcel_id`, params)).map(toParcel);

  return {
    parcelsInRange: (from, to, ids) =>
      ids && ids.length === 0
        ? Promise.resolve([])
        : ids
          ? parcels('parcel_date BETWEEN ? AND ? AND parcel_id IN (?)', [from, to, ids])
          : parcels('parcel_date BETWEEN ? AND ?', [from, to]),

    parcelsByConsignor: (name, from, to) => parcels('from_full_name = ? AND parcel_date BETWEEN ? AND ?', [name, from, to]),

    parcelsByDestination: (places, from, to) =>
      places.length === 0 ? Promise.resolve([]) : parcels('to_place_name IN (?) AND parcel_date BETWEEN ? AND ?', [places, from, to]),

    async tripLines(f) {
      const where = ['at.assigned_date BETWEEN ? AND ?'];
      const params: (string | number | string[])[] = [f.from, f.to];
      if (f.vehicleId !== undefined) { where.push('at.fk_vehicle_id = ?'); params.push(f.vehicleId); }
      if (f.places) {
        if (f.places.length === 0) return [];
        where.push('p.to_place_name IN (?)');
        params.push(f.places);
      }
      const rows = await db.query<TripRow & ParcelRow & { vehicle_no: string }>(
        `SELECT ${TRIP_COLUMNS}, ${parcelColumns('p')}, v.vehicle_no FROM add_tripsheet at
         JOIN parcel p ON p.parcel_id = at.fk_parcel_id
         JOIN add_vehical v ON v.vehical_id = at.fk_vehicle_id
         WHERE ${where.join(' AND ')} ORDER BY at.id`,
        params,
      );
      return rows.map((r) => ({ trip: toTripsheet(r), parcel: toParcel(r), vehicleNo: r.vehicle_no ?? '' }));
    },

    async vehicleById(id) {
      const [row] = await db.query<{ vehical_id: number; vehicle_no: string; owner_name: string }>(
        'SELECT vehical_id, vehicle_no, owner_name FROM add_vehical WHERE vehical_id = ?',
        [id],
      );
      return row ? { id: Number(row.vehical_id), vehicleNo: row.vehicle_no ?? '', ownerName: row.owner_name ?? '' } : null;
    },
  };
}
