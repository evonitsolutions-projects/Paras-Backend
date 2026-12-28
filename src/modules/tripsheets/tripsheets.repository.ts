import type { Db } from '../../core/db.js';
import { toDbNumber, toNumber } from '../../core/convert.js';
import { PARCEL_COLUMNS, parcelColumns, toParcel, type ParcelRow } from '../parcels/parcels.mapper.js';
import type { Parcel } from '../parcels/parcels.types.js';
import { toTripsheet, TRIP_COLUMNS, type TripRow } from './tripsheets.mapper.js';
import type { TripListQuery } from './tripsheets.schema.js';
import { tripPagination } from './tripsheets.schema.js';
import type { AssignInput, AssignResult, DriverOption, Tripsheet, TripRowWithVehicle, TripUpdateInput, TripWithParcel, VehicleTripRow } from './tripsheets.types.js';

export interface TripsheetsRepository {
  list(q: TripListQuery): Promise<{ rows: Tripsheet[]; total: number }>;
  /** A vehicle's rows with assigned_date inside the inclusive range, with their parcels, in tripsheet id order. */
  byVehicle(vehicleId: number, from: string, to: string): Promise<TripWithParcel[]>;
  /** Every row (with parcel and vehicle number) whose assigned_date is in the inclusive range, ordered for grouping. */
  tripsInRange(from: string, to: string): Promise<TripRowWithVehicle[]>;
  /** Sets the shared trip fields on every row of (vehicleId, assignedDate) in one transaction. Returns rows updated (0 = no such trip). */
  updateTrip(input: TripUpdateInput): Promise<number>;
  /** Parcels with parcel_status 1, newest first. */
  unassignedParcels(): Promise<Parcel[]>;
  /** Employees whose position is Driver, plus any with a driver login, by name. */
  drivers(search?: string): Promise<DriverOption[]>;
  /** Every employee, by name (the hamali workers of a trip are picked from here). */
  employees(search?: string, position?: string): Promise<DriverOption[]>;
  vehicleExists(id: number): Promise<boolean>;
  /** Raw rows (one per tripsheet row) for the per-vehicle totals. */
  vehicleTripRows(): Promise<VehicleTripRow[]>;
  /** One tripsheet row per parcel (skipping those already on a trip) and parcel_status -> 2, in one transaction. */
  assign(input: AssignInput): Promise<AssignResult>;
  /** Deletes the row and resets parcel_status to 1, in one transaction. Returns the parcel id, or null if missing. */
  cancel(id: number): Promise<number | null>;
}

/** `term%` (starts with) with LIKE wildcards in the term escaped. */
const likeStarts = (t: string) => `${t.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

/** A typed search returns at most this many names (the picker narrows as the user types). */
const SEARCH_LIMIT = 50;

/** `%term%` with LIKE wildcards in the term escaped. */
const likeContains = (t: string) => `%${t.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

export function createMySqlTripsheetsRepository(db: Db): TripsheetsRepository {
  return {
    async list(q) {
      const { limit, offset, orderBy } = tripPagination.toSql(q);
      const rows = await db.query<TripRow>(
        `SELECT ${TRIP_COLUMNS} FROM add_tripsheet at ORDER BY ${orderBy}, at.id DESC LIMIT ? OFFSET ?`,
        [limit, offset],
      );
      const count = await db.query<{ n: number }>('SELECT COUNT(*) AS n FROM add_tripsheet');
      return { rows: rows.map(toTripsheet), total: Number(count[0]?.n ?? 0) };
    },

    async byVehicle(vehicleId, from, to) {
      const rows = await db.query<TripRow & ParcelRow>(
        `SELECT ${TRIP_COLUMNS}, ${parcelColumns('p')} FROM add_tripsheet at
         JOIN parcel p ON p.parcel_id = at.fk_parcel_id
         WHERE at.fk_vehicle_id = ? AND at.assigned_date BETWEEN ? AND ? ORDER BY at.id`,
        [vehicleId, from, to],
      );
      return rows.map((r) => ({ ...toTripsheet(r), parcel: toParcel(r) }));
    },

    async tripsInRange(from, to) {
      const rows = await db.query<TripRow & ParcelRow & { vehicle_no: string | null }>(
        `SELECT ${TRIP_COLUMNS}, v.vehicle_no, ${parcelColumns('p')} FROM add_tripsheet at
         JOIN parcel p ON p.parcel_id = at.fk_parcel_id
         LEFT JOIN add_vehical v ON v.vehical_id = at.fk_vehicle_id
         WHERE at.assigned_date BETWEEN ? AND ? ORDER BY at.assigned_date DESC, at.fk_vehicle_id, at.id`,
        [from, to],
      );
      return rows.map((r) => ({ ...toTripsheet(r), vehicleNo: r.vehicle_no ?? '', parcel: toParcel(r) }));
    },

    async updateTrip(i) {
      return db.tx(async (q) => {
        const rows = await q.query<{ id: number }>(
          'SELECT id FROM add_tripsheet WHERE fk_vehicle_id = ? AND assigned_date = ? FOR UPDATE',
          [i.vehicleId, i.assignedDate],
        );
        if (rows.length === 0) return 0;
        await q.exec(
          'UPDATE add_tripsheet SET driverName = ?, hamali1 = ?, hamali2 = ?, diesel = ?, toll = ?, hamali_charge = ? WHERE fk_vehicle_id = ? AND assigned_date = ?',
          [i.driverName, i.hamali1, i.hamali2, toDbNumber(i.diesel), toDbNumber(i.toll), toDbNumber(i.hamaliCharge), i.vehicleId, i.assignedDate],
        );
        return rows.length;
      });
    },

    async unassignedParcels() {
      const rows = await db.query<ParcelRow>(
        `SELECT ${PARCEL_COLUMNS} FROM parcel WHERE parcel_status = '1' ORDER BY parcel_id DESC`,
      );
      return rows.map(toParcel);
    },

    async drivers(search) {
      const term = search?.trim();
      const rows = await db.query<{ emp_id: number; name: string }>(
        `SELECT e.emp_id, TRIM(CONCAT(TRIM(e.fname), ' ', TRIM(e.lname))) AS name
         FROM employee e LEFT JOIN \`position\` p ON p.position_id = e.position_id
         WHERE (LOWER(TRIM(p.position_name)) = 'driver'
           OR EXISTS (SELECT 1 FROM emp_password ep WHERE ep.emp_id = e.emp_id AND ep.role = 'driver'))${term ? " AND CONCAT(e.fname, ' ', e.lname) LIKE ?" : ''}
         ORDER BY name${term ? ` LIMIT ${SEARCH_LIMIT}` : ''}`,
        term ? [likeContains(term)] : [],
      );
      return rows.map((x) => ({ id: Number(x.emp_id), name: x.name }));
    },

    async employees(search, position) {
      const term = search?.trim();
      const pos = position?.trim().toLowerCase();
      const where: string[] = [];
      const params: string[] = [];
      if (pos) {
        where.push('(LOWER(TRIM(p.position_name)) LIKE ? OR LOWER(TRIM(d.dept_name)) LIKE ?)');
        params.push(likeStarts(pos), likeStarts(pos));
      }
      if (term) {
        where.push("CONCAT(e.fname, ' ', e.lname) LIKE ?");
        params.push(likeContains(term));
      }
      const rows = await db.query<{ emp_id: number; name: string }>(
        `SELECT e.emp_id, TRIM(CONCAT(TRIM(e.fname), ' ', TRIM(e.lname))) AS name
         FROM employee e LEFT JOIN \`position\` p ON p.position_id = e.position_id LEFT JOIN department d ON d.dept_id = e.dept_id
         ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
         ORDER BY name${term ? ` LIMIT ${SEARCH_LIMIT}` : ''}`,
        params,
      );
      return rows.map((x) => ({ id: Number(x.emp_id), name: x.name }));
    },

    async vehicleExists(id) {
      const rows = await db.query('SELECT vehical_id FROM add_vehical WHERE vehical_id = ?', [id]);
      return rows.length > 0;
    },

    async vehicleTripRows() {
      const rows = await db.query<{
        vehical_id: number; vehicle_no: string; type_of_vehical: string; mobile: string; no_of_package: string; total_amount: string;
      }>(
        `SELECT v.vehical_id, v.vehicle_no, v.type_of_vehical, v.mobile, p.no_of_package, p.total_amount
         FROM add_tripsheet at
         JOIN add_vehical v ON v.vehical_id = at.fk_vehicle_id
         JOIN parcel p ON p.parcel_id = at.fk_parcel_id
         ORDER BY v.vehical_id, at.id`,
      );
      return rows.map((r) => ({
        vehicleId: Number(r.vehical_id),
        vehicleNo: r.vehicle_no ?? '',
        type: r.type_of_vehical ?? '',
        ownerMobile: r.mobile ?? '',
        noOfPackage: r.no_of_package ?? '',
        total: toNumber(r.total_amount),
      }));
    },

    async assign(i) {
      return db.tx(async (q) => {
        const assigned: number[] = [];
        const skipped: number[] = [];
        const seen = new Set<number>();
        for (const parcelId of i.parcelIds) {
          if (seen.has(parcelId)) continue;
          seen.add(parcelId);
          const exists = await q.query('SELECT parcel_id FROM parcel WHERE parcel_id = ? FOR UPDATE', [parcelId]);
          const taken = await q.query('SELECT id FROM add_tripsheet WHERE fk_parcel_id = ?', [parcelId]);
          if (exists.length === 0 || taken.length > 0) {
            skipped.push(parcelId);
            continue;
          }
          // Columns the legacy form never fills get explicit values (strict SQL mode has no defaults for them).
          await q.exec(
            `INSERT INTO add_tripsheet (fk_vehicle_id, fk_parcel_id, status, assigned_date, driverName, hamali1, hamali2,
               diesel, toll, hamali_charge, deliverystatus, advance, reason, cDate, url)
             VALUES (?, ?, '', ?, ?, ?, ?, ?, ?, ?, 0, '0', '', ?, '')`,
            [i.vehicleId, parcelId, i.assignedDate, i.driverName, i.hamali1, i.hamali2, toDbNumber(i.diesel), toDbNumber(i.toll),
              toDbNumber(i.hamaliCharge), i.assignedDate],
          );
          await q.exec("UPDATE parcel SET parcel_status = '2' WHERE parcel_id = ?", [parcelId]);
          assigned.push(parcelId);
        }
        return { assigned, skipped };
      });
    },

    async cancel(id) {
      return db.tx(async (q) => {
        const rows = await q.query<{ fk_parcel_id: number }>('SELECT fk_parcel_id FROM add_tripsheet WHERE id = ? FOR UPDATE', [id]);
        const row = rows[0];
        if (!row) return null;
        await q.exec('DELETE FROM add_tripsheet WHERE id = ?', [id]);
        await q.exec("UPDATE parcel SET parcel_status = '1' WHERE parcel_id = ?", [row.fk_parcel_id]);
        return Number(row.fk_parcel_id);
      });
    },
  };
}
