import type { TripsheetsRepository } from '../../../src/modules/tripsheets/tripsheets.repository.js';
import type { Tripsheet } from '../../../src/modules/tripsheets/tripsheets.types.js';
import { createMemoryDb, type MemoryDb } from '../parcels/parcels.memory.js';

export type TripRecord = Tripsheet;

/** Same contract as the SQL: case-insensitive contains, sorted by name, at most 50 when searching. */
function byName(list: { id: number; name: string }[], search?: string): { id: number; name: string }[] {
  const term = search?.trim().toLowerCase();
  const rows = list.filter((d) => !term || d.name.toLowerCase().includes(term)).map((d) => ({ id: d.id, name: d.name })).sort((a, b) => a.name.localeCompare(b.name));
  return term ? rows.slice(0, 50) : rows;
}

export function createMemoryTripsheetsRepository(db: MemoryDb = createMemoryDb()): TripsheetsRepository & { db: MemoryDb } {
  return {
    db,
    async list(q) {
      const key = { id: 'id', assignedDate: 'assignedDate', vehicleId: 'vehicleId', parcelId: 'parcelId', driverName: 'driverName' }[q.sort] as keyof Tripsheet;
      const sorted = db.trips.map((t) => ({ ...t })).sort((a, b) => (a[key] < b[key] ? -1 : a[key] > b[key] ? 1 : 0) * (q.dir === 'desc' ? -1 : 1));
      return { rows: sorted.slice((q.page - 1) * q.limit, q.page * q.limit), total: sorted.length };
    },
    async byVehicle(vehicleId, from, to) {
      return db.trips
        .filter((t) => t.vehicleId === vehicleId && t.assignedDate >= from && t.assignedDate <= to)
        .flatMap((t) => {
          const parcel = db.parcels.find((p) => p.id === t.parcelId);
          return parcel ? [{ ...t, parcel: { ...parcel } }] : [];
        });
    },
    async tripsInRange(from, to) {
      return db.trips
        .filter((t) => t.assignedDate >= from && t.assignedDate <= to)
        .sort((a, b) => (a.assignedDate < b.assignedDate ? 1 : a.assignedDate > b.assignedDate ? -1 : a.vehicleId - b.vehicleId || a.id - b.id))
        .flatMap((t) => {
          const parcel = db.parcels.find((p) => p.id === t.parcelId);
          const vehicle = db.vehicles.find((v) => v.id === t.vehicleId);
          return parcel ? [{ ...t, vehicleNo: vehicle?.vehicleNo ?? '', parcel: { ...parcel } }] : [];
        });
    },
    async updateTrip(i) {
      const rows = db.trips.filter((t) => t.vehicleId === i.vehicleId && t.assignedDate === i.assignedDate);
      for (const t of rows) Object.assign(t, { driverName: i.driverName, hamali1: i.hamali1, hamali2: i.hamali2, diesel: i.diesel, toll: i.toll, hamaliCharge: i.hamaliCharge });
      return rows.length;
    },
    async unassignedParcels() {
      return db.parcels.filter((p) => p.parcelStatus === 1).sort((a, b) => b.id - a.id).map((p) => ({ ...p }));
    },
    async employees(search, position) {
      const pos = position?.trim().toLowerCase();
      // Drivers carry no position in the memory db, so a position filter only keeps the helpers that have a matching one.
      const all = [...db.drivers.map((d) => ({ ...d, position: 'driver' })), ...(db.helpers ?? [])];
      return byName(pos ? all.filter((e) => (e.position ?? '').toLowerCase().startsWith(pos)) : all, search);
    },
    async drivers(search) {
      return byName(db.drivers, search);
    },
    async vehicleExists(id) {
      return db.vehicles.some((v) => v.id === id);
    },
    async vehicleTripRows() {
      const out = [];
      for (const v of [...db.vehicles].sort((a, b) => a.id - b.id)) {
        for (const t of db.trips.filter((x) => x.vehicleId === v.id)) {
          const p = db.parcels.find((x) => x.id === t.parcelId);
          if (p) out.push({ vehicleId: v.id, vehicleNo: v.vehicleNo, type: v.type, ownerMobile: v.mobile, noOfPackage: p.noOfPackage, total: p.total });
        }
      }
      return out;
    },
    async assign(i) {
      const assigned: number[] = [];
      const skipped: number[] = [];
      for (const parcelId of new Set(i.parcelIds)) {
        const parcel = db.parcels.find((p) => p.id === parcelId);
        if (!parcel || db.trips.some((t) => t.parcelId === parcelId)) {
          skipped.push(parcelId);
          continue;
        }
        const { parcelIds: _ids, ...trip } = i;
        db.trips.push({ ...trip, id: db.nextTripId++, parcelId });
        parcel.parcelStatus = 2;
        assigned.push(parcelId);
      }
      return { assigned, skipped };
    },
    async cancel(id) {
      const i = db.trips.findIndex((t) => t.id === id);
      if (i < 0) return null;
      const [row] = db.trips.splice(i, 1);
      const parcel = db.parcels.find((p) => p.id === row!.parcelId);
      if (parcel) parcel.parcelStatus = 1;
      return row!.parcelId;
    },
  };
}
