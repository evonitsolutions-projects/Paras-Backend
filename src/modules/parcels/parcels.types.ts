/** parcel.parcel_status: 1 = not on a trip, 2 = on a trip. */
export type ParcelStatus = 1 | 2;
/** parcel.status_of_amount: 1 = To Pay, 2 = Paid. */
export type PaymentStatus = 1 | 2;

/** API shape of a `parcel` row (mirrors frontend src/types/parcel.ts; money as numbers). */
export interface Parcel {
  id: number;
  date: string;
  consignorName: string;
  consignorPhone: string;
  consignorPhone1: string;
  consignorAddress: string;
  fromCity: string;
  consigneeName: string;
  consigneePhone: string;
  consigneePhone1: string;
  /** Saved into both to_place_name and to_address. */
  toCity: string;
  invoice: string;
  /** Three comma-joined slots ("A,B,"). */
  material: string;
  /** Three comma-joined slots ("3,4,"). */
  noOfPackage: string;
  description: string;
  weight: string;
  freight: number;
  hamali: number;
  crossAmount: number;
  otherCharges: number;
  total: number;
  amtPaid: number;
  amtPending: number;
  statusOfAmount: PaymentStatus;
  parcelStatus: ParcelStatus;
}

export type ParcelInput = Omit<Parcel, 'id' | 'total' | 'amtPending' | 'parcelStatus'>;

/** What the repository persists: input plus the server-computed amounts. */
export type ParcelWrite = ParcelInput & { total: number; amtPending: number };

export const PARCEL_SORT_KEYS = [
  'id', 'date', 'material', 'noOfPackage', 'weight', 'consignorName', 'consigneeName',
  'consignorAddress', 'toCity', 'total', 'statusOfAmount',
] as const;
export type ParcelSortKey = (typeof PARCEL_SORT_KEYS)[number];

export interface ParcelListQuery {
  from?: string | undefined;
  to?: string | undefined;
  search?: string | undefined;
  /** Set by the service for a manager: only these parcels. Never read from the request. */
  ids?: number[] | undefined;
  /** Managers only: 'all' lists every manager's parcels. */
  scope?: 'mine' | 'all' | undefined;
  page: number;
  limit: number;
  sort: ParcelSortKey;
  dir: 'asc' | 'desc';
}
