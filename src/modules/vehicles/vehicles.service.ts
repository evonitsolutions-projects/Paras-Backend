import type { ServiceContext } from '../../container.js';
import { ConflictError, NotFoundError, ValidationError } from '../../core/errors.js';
import {
  DOC_KEYS,
  type DocKey,
  type UploadedDocs,
  type Vehicle,
  type VehicleExpiry,
  type VehicleFields,
  type VehicleFilter,
  type VehicleType,
} from './vehicles.types.js';

export interface VehiclesService {
  list(filter: VehicleFilter): Promise<Vehicle[]>;
  /** Vehicles offered on the tripsheet form (available_status 1). */
  available(): Promise<Vehicle[]>;
  get(id: number): Promise<Vehicle>;
  create(fields: VehicleFields, docs: UploadedDocs): Promise<Vehicle>;
  /** A document is replaced only when a new file was uploaded; `replaced` lists the old files now orphaned. */
  update(id: number, fields: VehicleFields, docs: UploadedDocs): Promise<{ vehicle: Vehicle; replaced: string[] }>;
  remove(id: number): Promise<void>;
  expiry(): Promise<VehicleExpiry[]>;
  listTypes(): Promise<VehicleType[]>;
  createType(name: string): Promise<VehicleType>;
  /** Stored file name of one document (404 when the vehicle or document is missing). */
  documentFile(id: number, doc: DocKey): Promise<string>;
}

export function createVehiclesService(ctx: ServiceContext): VehiclesService {
  const repo = ctx.repos.vehicles;

  async function mustGet(id: number): Promise<Vehicle> {
    const v = await repo.get(id);
    if (!v) throw new NotFoundError('Vehicle not found');
    return v;
  }

  return {
    list: (filter) => repo.list(filter),
    available: () => repo.list({ availableStatus: 1 }),
    get: mustGet,
    async create(fields, docs) {
      const missing = DOC_KEYS.filter((k) => !docs[k]);
      if (missing.length) {
        throw new ValidationError('All four documents are required', missing.map((k) => ({ path: k, message: 'File is required' })));
      }
      const id = await repo.create({ ...fields, rcBook: docs.rcBook!, license: docs.license!, insurance: docs.insurance!, puc: docs.puc! });
      return mustGet(id);
    },
    async update(id, fields, docs) {
      const prev = await mustGet(id);
      const replaced: string[] = [];
      const merged = { rcBook: prev.rcBook, license: prev.license, insurance: prev.insurance, puc: prev.puc };
      for (const k of DOC_KEYS) {
        const next = docs[k];
        if (next) {
          if (prev[k]) replaced.push(prev[k]);
          merged[k] = next;
        }
      }
      await repo.update(id, { ...fields, ...merged });
      return { vehicle: await mustGet(id), replaced };
    },
    async remove(id) {
      try {
        if (!(await repo.remove(id))) throw new NotFoundError('Vehicle not found');
      } catch (err) {
        if ((err as { code?: string }).code === 'ER_ROW_IS_REFERENCED_2') {
          throw new ConflictError('Vehicle has tripsheet entries and cannot be deleted');
        }
        throw err;
      }
    },
    async expiry() {
      return (await repo.list({})).map((v) => ({
        id: v.id,
        vehicleNo: v.vehicleNo,
        ownerName: v.ownerName,
        rcEx: v.rcEx,
        insuranceEx: v.insuranceEx,
        licenseEx: v.licenseEx,
        pucEx: v.pucEx,
        rcBook: v.rcBook,
        insurance: v.insurance,
        license: v.license,
        puc: v.puc,
      }));
    },
    listTypes: () => repo.listTypes(),
    async createType(name) {
      if (await repo.findTypeByName(name)) throw new ConflictError('Vehicle type already exists');
      const id = await repo.createType(name);
      return { id, name };
    },
    async documentFile(id, doc) {
      const file = (await mustGet(id))[doc];
      if (!file) throw new NotFoundError('Document not found');
      return file;
    },
  };
}
