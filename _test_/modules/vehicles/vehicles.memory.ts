import type { VehiclesRepository } from '../../../src/modules/vehicles/vehicles.repository.js';
import type { Vehicle, VehicleType } from '../../../src/modules/vehicles/vehicles.types.js';

export function sampleVehicle(over: Partial<Vehicle> = {}): Vehicle {
  return {
    id: 1, vehicleNo: 'MH12AB1234', chesisNo: 'CH1', ownerName: 'Ramesh', type: 'Tempo', brand: 'Tata', mobile: '9825012345',
    capacity: '2T', rcBook: 'rc-old.pdf', license: 'lic-old.pdf', insurance: 'ins-old.pdf', puc: 'puc-old.pdf',
    registerDate: '2024-01-10', availableStatus: 1, rcEx: '2027-01-01', licenseEx: '2027-02-01', insuranceEx: '2027-03-01', pucEx: '2027-04-01',
    ...over,
  };
}

export function createMemoryVehiclesRepository(seed: Vehicle[] = [], types: VehicleType[] = []): VehiclesRepository & { rows: Vehicle[]; types: VehicleType[] } {
  const rows = seed.map((v) => ({ ...v }));
  const typeRows = types.map((t) => ({ ...t }));
  let nextId = Math.max(0, ...rows.map((r) => r.id)) + 1;
  let nextTypeId = Math.max(0, ...typeRows.map((r) => r.id)) + 1;
  return {
    rows,
    types: typeRows,
    async list(f) {
      return rows
        .filter((v) => (!f.from || v.registerDate >= f.from) && (!f.to || v.registerDate <= f.to) && (!f.availableStatus || v.availableStatus === f.availableStatus))
        .map((v) => ({ ...v }));
    },
    async get(id) {
      const v = rows.find((r) => r.id === id);
      return v ? { ...v } : null;
    },
    async create(input) {
      const id = nextId++;
      rows.push({ ...input, id });
      return id;
    },
    async update(id, input) {
      const i = rows.findIndex((r) => r.id === id);
      if (i < 0) return false;
      rows[i] = { ...input, id };
      return true;
    },
    async remove(id) {
      const i = rows.findIndex((r) => r.id === id);
      if (i < 0) return false;
      rows.splice(i, 1);
      return true;
    },
    async listTypes() {
      return typeRows.map((t) => ({ ...t }));
    },
    async findTypeByName(name) {
      const t = typeRows.find((r) => r.name === name);
      return t ? { ...t } : null;
    },
    async createType(name) {
      const id = nextTypeId++;
      typeRows.push({ id, name });
      return id;
    },
  };
}
