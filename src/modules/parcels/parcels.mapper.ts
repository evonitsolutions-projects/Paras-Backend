import { toNumber } from '../../core/convert.js';
import type { Parcel, ParcelStatus, PaymentStatus } from './parcels.types.js';

/** Columns of the legacy `parcel` table that the API reads (use as `SELECT ${PARCEL_COLUMNS} FROM parcel`). */
export const PARCEL_COLUMNS =
  'parcel_id, from_place_name, from_full_name, from_phone, from_phone1, from_address, to_place_name, to_full_name, ' +
  'to_phone, to_phone1, parcel_date, material, no_of_package, description, weight, freight_charges, hamali, ' +
  'cross_amount, other_charges, total_amount, amt_pending, amt_paid, status_of_amount, parcel_status, invoice';

/** The same columns qualified with a table alias (for joins). */
export const parcelColumns = (alias: string): string =>
  PARCEL_COLUMNS.split(', ').map((c) => `${alias}.${c}`).join(', ');

export interface ParcelRow {
  parcel_id: number;
  from_place_name: string | null;
  from_full_name: string | null;
  from_phone: string | null;
  from_phone1: string | null;
  from_address: string | null;
  to_place_name: string | null;
  to_full_name: string | null;
  to_phone: string | null;
  to_phone1: string | null;
  parcel_date: string | null;
  material: string | null;
  no_of_package: string | null;
  description: string | null;
  weight: string | null;
  freight_charges: string | null;
  hamali: string | null;
  cross_amount: string | null;
  other_charges: string | null;
  total_amount: string | null;
  amt_pending: string | null;
  amt_paid: string | null;
  status_of_amount: string | null;
  parcel_status: string | null;
  invoice: string | null;
}

const s = (v: string | null | undefined): string => v ?? '';
const date = (v: unknown): string => (typeof v === 'string' ? v.slice(0, 10) : v instanceof Date ? v.toISOString().slice(0, 10) : '');

export function toParcel(r: ParcelRow): Parcel {
  return {
    id: Number(r.parcel_id),
    date: date(r.parcel_date),
    consignorName: s(r.from_full_name),
    consignorPhone: s(r.from_phone),
    consignorPhone1: s(r.from_phone1),
    consignorAddress: s(r.from_address),
    fromCity: s(r.from_place_name),
    consigneeName: s(r.to_full_name),
    consigneePhone: s(r.to_phone),
    consigneePhone1: s(r.to_phone1),
    toCity: s(r.to_place_name),
    invoice: s(r.invoice),
    material: s(r.material),
    noOfPackage: s(r.no_of_package),
    description: s(r.description),
    weight: s(r.weight),
    freight: toNumber(r.freight_charges),
    hamali: toNumber(r.hamali),
    crossAmount: toNumber(r.cross_amount),
    otherCharges: toNumber(r.other_charges),
    total: toNumber(r.total_amount),
    amtPaid: toNumber(r.amt_paid),
    amtPending: toNumber(r.amt_pending),
    // Anything that is not 1 (To Pay) is Paid, as every legacy report treats it.
    statusOfAmount: (Number(r.status_of_amount) === 1 ? 1 : 2) as PaymentStatus,
    parcelStatus: (Number(r.parcel_status) === 2 ? 2 : 1) as ParcelStatus,
  };
}
