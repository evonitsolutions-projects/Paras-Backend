import type { Db } from '../../core/db.js';
import type { AvailableStatus, Vehicle, VehicleFilter, VehicleInput, VehicleType } from './vehicles.types.js';

export interface VehiclesRepository {
  list(filter: VehicleFilter): Promise<Vehicle[]>;
  get(id: number): Promise<Vehicle | null>;
  create(input: VehicleInput): Promise<number>;
  update(id: number, input: VehicleInput): Promise<boolean>;
  remove(id: number): Promise<boolean>;
  listTypes(): Promise<VehicleType[]>;
  findTypeByName(name: string): Promise<VehicleType | null>;
  createType(name: string): Promise<number>;
}

interface Row {
  vehical_id: number;
  vehicle_no: string;
  chesis_no: string;
  owner_name: string;
  type_of_vehical: string;
  brand: string;
  mobile: string;
  capacity: string;
  rc_book: string;
  license: string;
  insurance: string;
  upload_puc: string;
  register_date: string;
  available_status: string;
  rc_ex: string;
  license_ex: string;
  insurance_ex: string;
  puc_ex: string;
}

const COLUMNS = `vehical_id, vehicle_no, chesis_no, owner_name, type_of_vehical, brand, mobile, capacity,
  rc_book, license, insurance, upload_puc, register_date, available_status, rc_ex, license_ex, insurance_ex, puc_ex`;

const toDto = (r: Row): Vehicle => ({
  id: r.vehical_id,
  vehicleNo: r.vehicle_no,
  chesisNo: r.chesis_no,
  ownerName: r.owner_name,
  type: r.type_of_vehical,
  brand: r.brand,
  mobile: r.mobile,
  capacity: r.capacity,
  rcBook: r.rc_book,
  license: r.license,
  insurance: r.insurance,
  puc: r.upload_puc,
  registerDate: r.register_date,
  availableStatus: (Number(r.available_status) === 2 ? 2 : 1) as AvailableStatus,
  rcEx: r.rc_ex,
  licenseEx: r.license_ex,
  insuranceEx: r.insurance_ex,
  pucEx: r.puc_ex,
});

const toParams = (i: VehicleInput) => [
  i.vehicleNo, i.chesisNo, i.ownerName, i.type, i.brand, i.mobile, i.capacity,
  i.rcBook, i.license, i.insurance, i.puc, i.registerDate, String(i.availableStatus),
  i.rcEx, i.licenseEx, i.insuranceEx, i.pucEx,
];

export function createMySqlVehiclesRepository(db: Db): VehiclesRepository {
  return {
    async list(filter) {
      const where: string[] = [];
      const params: (string | number)[] = [];
      if (filter.from) { where.push('register_date >= ?'); params.push(filter.from); }
      if (filter.to) { where.push('register_date <= ?'); params.push(filter.to); }
      if (filter.availableStatus) { where.push('available_status = ?'); params.push(String(filter.availableStatus)); }
      const sql = `SELECT ${COLUMNS} FROM add_vehical${where.length ? ` WHERE ${where.join(' AND ')}` : ''} ORDER BY vehical_id`;
      return (await db.query<Row>(sql, params)).map(toDto);
    },
    async get(id) {
      const rows = await db.query<Row>(`SELECT ${COLUMNS} FROM add_vehical WHERE vehical_id = ?`, [id]);
      return rows[0] ? toDto(rows[0]) : null;
    },
    async create(i) {
      const res = await db.exec(
        `INSERT INTO add_vehical (vehicle_no, chesis_no, owner_name, type_of_vehical, brand, mobile, capacity,
           rc_book, license, insurance, upload_puc, register_date, available_status, rc_ex, license_ex, insurance_ex, puc_ex)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        toParams(i),
      );
      return res.insertId;
    },
    async update(id, i) {
      const res = await db.exec(
        `UPDATE add_vehical SET vehicle_no = ?, chesis_no = ?, owner_name = ?, type_of_vehical = ?, brand = ?, mobile = ?,
           capacity = ?, rc_book = ?, license = ?, insurance = ?, upload_puc = ?, register_date = ?, available_status = ?,
           rc_ex = ?, license_ex = ?, insurance_ex = ?, puc_ex = ? WHERE vehical_id = ?`,
        [...toParams(i), id],
      );
      return res.affectedRows > 0;
    },
    async remove(id) {
      return (await db.exec('DELETE FROM add_vehical WHERE vehical_id = ?', [id])).affectedRows > 0;
    },
    async listTypes() {
      const rows = await db.query<{ id: number; vehical: string }>('SELECT id, vehical FROM vehicles ORDER BY id');
      return rows.map((r) => ({ id: r.id, name: r.vehical }));
    },
    async findTypeByName(name) {
      const rows = await db.query<{ id: number; vehical: string }>('SELECT id, vehical FROM vehicles WHERE vehical = ? LIMIT 1', [name]);
      return rows[0] ? { id: rows[0].id, name: rows[0].vehical } : null;
    },
    async createType(name) {
      return (await db.exec('INSERT INTO vehicles (vehical) VALUES (?)', [name])).insertId;
    },
  };
}
