import type { ReportsRepository } from '../../../src/modules/reports/reports.repository.js';
import type { TripLineRow } from '../../../src/modules/reports/reports.types.js';
import { createMemoryDb, type MemoryDb } from '../parcels/parcels.memory.js';

export function createMemoryReportsRepository(db: MemoryDb = createMemoryDb()): ReportsRepository {
  const inRange = (d: string, from: string, to: string) => d >= from && d <= to;
  const byId = <T extends { id: number }>(rows: T[]) => [...rows].sort((a, b) => a.id - b.id);
  return {
    async parcelsInRange(from, to, ids) {
      return byId(db.parcels.filter((p) => inRange(p.date, from, to) && (!ids || ids.includes(p.id)))).map((p) => ({ ...p }));
    },
    async parcelsByConsignor(name, from, to) {
      return byId(db.parcels.filter((p) => p.consignorName === name && inRange(p.date, from, to))).map((p) => ({ ...p }));
    },
    async parcelsByDestination(places, from, to) {
      return byId(db.parcels.filter((p) => places.includes(p.toCity) && inRange(p.date, from, to))).map((p) => ({ ...p }));
    },
    async tripLines(f) {
      const out: TripLineRow[] = [];
      for (const t of byId(db.trips)) {
        if (!inRange(t.assignedDate, f.from, f.to)) continue;
        if (f.vehicleId !== undefined && t.vehicleId !== f.vehicleId) continue;
        const parcel = db.parcels.find((p) => p.id === t.parcelId);
        const vehicle = db.vehicles.find((v) => v.id === t.vehicleId);
        if (!parcel || !vehicle) continue;
        if (f.places && !f.places.includes(parcel.toCity)) continue;
        out.push({ trip: { ...t }, parcel: { ...parcel }, vehicleNo: vehicle.vehicleNo });
      }
      return out;
    },
    async vehicleById(id) {
      const v = db.vehicles.find((x) => x.id === id);
      return v ? { id: v.id, vehicleNo: v.vehicleNo, ownerName: v.ownerName } : null;
    },
  };
}
