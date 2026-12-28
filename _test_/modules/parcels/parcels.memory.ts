import type { ParcelsRepository } from '../../../src/modules/parcels/parcels.repository.js';
import type { Parcel, ParcelListQuery, ParcelWrite } from '../../../src/modules/parcels/parcels.types.js';
import type { TripRecord } from '../tripsheets/tripsheets.memory.js';

export interface MemoryVehicle { id: number; vehicleNo: string; ownerName: string; type: string; mobile: string; availableStatus?: 1 | 2 }

/** One shared in-memory "database" so parcels, tripsheets and reports repositories see the same rows. */
export interface MemoryDb {
  parcels: Parcel[];
  trips: TripRecord[];
  vehicles: MemoryVehicle[];
  drivers: { id: number; name: string }[];
  /** Employees without a driver login (hamali workers). */
  helpers?: { id: number; name: string; position?: string }[];
  nextParcelId: number;
  nextTripId: number;
}

export function createMemoryDb(seed: { parcels?: Parcel[]; trips?: TripRecord[]; vehicles?: MemoryVehicle[]; drivers?: { id: number; name: string }[] } = {}): MemoryDb {
  const parcels = (seed.parcels ?? []).map((p) => ({ ...p }));
  const trips = (seed.trips ?? []).map((t) => ({ ...t }));
  return {
    parcels,
    trips,
    vehicles: (seed.vehicles ?? []).map((v) => ({ ...v })),
    drivers: (seed.drivers ?? []).map((d) => ({ ...d })),
    nextParcelId: Math.max(0, ...parcels.map((p) => p.id)) + 1,
    nextTripId: Math.max(0, ...trips.map((t) => t.id)) + 1,
  };
}

export function makeParcel(over: Partial<Parcel> = {}): Parcel {
  return {
    id: 1, date: '2024-04-01', consignorName: 'SHREE ARYAN SAREES', consignorPhone: '', consignorPhone1: '', consignorAddress: '',
    fromCity: 'Belgaum', consigneeName: 'NAVIN', consigneePhone: '', consigneePhone1: '', toCity: 'ITAGI CROSS', invoice: '',
    material: 'DAG,,', noOfPackage: '3,,', description: '', weight: '', freight: 210, hamali: 0, crossAmount: 0, otherCharges: 0,
    total: 220, amtPaid: 0, amtPending: 220, statusOfAmount: 1, parcelStatus: 1, ...over,
  };
}

const SORT: Record<string, (p: Parcel) => string | number> = {
  id: (p) => p.id, date: (p) => p.date, material: (p) => p.material, noOfPackage: (p) => p.noOfPackage, weight: (p) => p.weight,
  consignorName: (p) => p.consignorName, consigneeName: (p) => p.consigneeName, consignorAddress: (p) => p.consignorAddress,
  toCity: (p) => p.toCity, total: (p) => p.total, statusOfAmount: (p) => p.statusOfAmount,
};

export function createMemoryParcelsRepository(db: MemoryDb = createMemoryDb()): ParcelsRepository & { db: MemoryDb } {
  return {
    db,
    async list(q: ParcelListQuery) {
      const needle = q.search?.trim().toLowerCase();
      let rows = db.parcels.filter((p) => {
        if (q.ids && !q.ids.includes(p.id)) return false;
        if (needle) {
          return [String(p.id), p.material, p.consignorName, p.consigneeName, p.consignorAddress, p.toCity].some((s) =>
            s.toLowerCase().includes(needle),
          );
        }
        if (q.ids && !q.ids.includes(p.id)) return false;
        if (q.from && p.date < q.from) return false;
        if (q.to && p.date > q.to) return false;
        return true;
      });
      const key = SORT[q.sort]!;
      rows = [...rows].sort((a, b) => {
        const x = key(a), y = key(b);
        const c = x < y ? -1 : x > y ? 1 : 0;
        return (q.dir === 'desc' ? -c : c) || b.id - a.id;
      });
      const start = (q.page - 1) * q.limit;
      return { rows: rows.slice(start, start + q.limit).map((p) => ({ ...p })), total: rows.length };
    },
    async findById(id) {
      const p = db.parcels.find((x) => x.id === id);
      return p ? { ...p } : null;
    },
    async insert(d: ParcelWrite) {
      const id = db.nextParcelId++;
      db.parcels.push({ ...d, id, parcelStatus: 1 });
      return id;
    },
    async update(id, d) {
      const i = db.parcels.findIndex((x) => x.id === id);
      if (i < 0) return false;
      db.parcels[i] = { ...d, id, parcelStatus: db.parcels[i]!.parcelStatus };
      return true;
    },
    async remove(id) {
      const i = db.parcels.findIndex((x) => x.id === id);
      if (i < 0) return false;
      db.parcels.splice(i, 1);
      db.trips = db.trips.filter((t) => t.parcelId !== id);
      return true;
    },
  };
}
