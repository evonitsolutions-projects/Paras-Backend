import crypto from 'node:crypto';
import type { Db } from '../../src/core/db.js';
import { createMySqlParcelsRepository } from '../../src/modules/parcels/parcels.repository.js';
import type { ParcelWrite } from '../../src/modules/parcels/parcels.types.js';

export const marker = () => `INT${crypto.randomUUID().slice(0, 8)}`;

export const parcelWrite = (name: string, over: Partial<ParcelWrite> = {}): ParcelWrite => ({
  date: '2031-01-15', consignorName: name, consignorPhone: '', consignorPhone1: '', consignorAddress: '', fromCity: 'Belgaum',
  consigneeName: 'CNEE', consigneePhone: '', consigneePhone1: '', toCity: 'INTCITY', invoice: '', material: 'DAG,,', noOfPackage: '3,2,',
  description: '', weight: '', freight: 100, hamali: 20, crossAmount: 5, otherCharges: 3, amtPaid: 50, statusOfAmount: 1,
  total: 138, amtPending: 88, ...over,
});

export async function insertVehicle(db: Db, no: string): Promise<number> {
  const res = await db.exec(
    `INSERT INTO add_vehical (vehicle_no, chesis_no, owner_name, type_of_vehical, brand, mobile, capacity, rc_book, license, insurance,
       upload_puc, register_date, available_status, rc_ex, license_ex, insurance_ex, puc_ex)
     VALUES (?, ?, 'OWNER', 'Tempo', 'b', '9999999999', '1', '', '', '', '', '2031-01-01', '1', '2031-01-01', '2031-01-01', '2031-01-01', '2031-01-01')`,
    [no, `CH-${no}`],
  );
  return res.insertId;
}

export async function cleanup(db: Db, vehicleIds: number[], consignor: string) {
  await db.exec('DELETE FROM add_tripsheet WHERE fk_parcel_id IN (SELECT parcel_id FROM parcel WHERE from_full_name = ?)', [consignor]);
  await db.exec('DELETE FROM parcel WHERE from_full_name = ?', [consignor]);
  for (const id of vehicleIds) await db.exec('DELETE FROM add_vehical WHERE vehical_id = ?', [id]);
}

export const parcelsRepo = (db: Db) => createMySqlParcelsRepository(db);
