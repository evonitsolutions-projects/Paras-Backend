import type { ParcelRow } from '../parcels/parcels.mapper.js';

export type PaymentMode = 'cash' | 'upi';

/** The employee behind a driver login (`emp_password.emp_id` -> `employee`). */
export interface DriverEmployee {
  empId: number;
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  address: string;
  joinDate: string;
  username: string;
}

export interface DriverProfile {
  id: number;
  name: string;
  username: string;
  phone: string;
  email: string;
  address: string;
  joinDate: string;
}

/** A parcel on one of the driver's trips, as stored (varchar money already parsed by toParcel in the service). */
export type DriverParcelRow = ParcelRow & {
  assigned_date: string | Date | null;
  vehicle_no: string | null;
  to_address: string | null;
  collected: string | number | null;
  /** The trip's hamali workers and charge (same on every row of one vehicle and date). */
  hamali1?: string | null;
  hamali2?: string | null;
  hamali_charge?: string | number | null;
};

export interface DriverPaymentRecord {
  id: number;
  parcelId: number;
  empId: number;
  mode: PaymentMode;
  amount: number;
  transactionNo: string | null;
  screenshot: string | null;
  createdAt: string;
}

/** API shape of one payment (the file name is never exposed; clients use `hasScreenshot` + the screenshot route). */
export interface DriverPayment {
  id: number;
  parcelId: number;
  mode: PaymentMode;
  amount: number;
  transactionNo: string;
  hasScreenshot: boolean;
  createdAt: string;
}

export interface DriverParcel {
  id: number;
  date: string;
  assignedDate: string;
  vehicleNo: string;
  consignorName: string;
  consigneeName: string;
  consigneePhone: string;
  consigneePhone1: string;
  toCity: string;
  toAddress: string;
  /** Hamali workers and charge of the trip this parcel is on. */
  hamali: string[];
  hamaliCharge: number;
  material: string;
  noOfPackage: string;
  total: number;
  /** Money the driver has already collected on this parcel. */
  collected: number;
  /** What is still to be collected (0 for a parcel the consignor already paid). */
  due: number;
  paid: boolean;
}

export interface DriverParcelDetail extends DriverParcel {
  payments: DriverPayment[];
}

/** One stop of a trip: every parcel for a destination city. */
export interface DriverStop {
  city: string;
  parcels: number;
  /** Still to collect at this stop. */
  due: number;
}

/**
 * The driver's trip on one date: the vehicle he drives that day and where it goes. The vehicle can differ from
 * day to day, so it is read from that day's tripsheet rows.
 */
export interface DriverTrip {
  date: string;
  vehicleNo: string;
  parcels: number;
  delivered: number;
  dueAmount: number;
  /** Destinations in order of first appearance (lowest LR first). */
  route: DriverStop[];
  /** Hamali workers (names from the employee list) and what the trip pays for hamali. */
  hamali: string[];
  hamaliCharge: number;
}

export interface DriverDashboard {
  /** Today's trips (usually one; two if the driver has two vehicles today). Empty when nothing is assigned. */
  trips: DriverTrip[];
  /** Trip window the counts cover (last 7 days, ending today). */
  from: string;
  to: string;
  parcels: number;
  delivered: number;
  pending: number;
  /** Money still to collect over the window. */
  dueAmount: number;
  /** Collected today by this driver. */
  today: { cash: number; upi: number; total: number; count: number };
}

export interface PaymentInput {
  empId: number;
  driverKey: string;
  parcelId: number;
  mode: PaymentMode;
  amount: number;
  transactionNo: string | null;
  screenshot: string | null;
}

export type RecordResult =
  | { kind: 'ok'; payment: DriverPaymentRecord }
  | { kind: 'not_found' }
  | { kind: 'overpay'; due: number };

/** Why a driver brought a parcel back. Clients show a label for each. */
export const RETURN_REASONS = ['consignee_not_found', 'consignee_refused', 'wrong_address', 'payment_issue', 'damaged', 'other'] as const;
export type ReturnReason = (typeof RETURN_REASONS)[number];

export interface ReturnInput {
  empId: number;
  driverKey: string;
  driverName: string;
  parcelId: number;
  reason: ReturnReason;
  note: string | null;
}

export interface ReturnRecord {
  id: number;
  parcelId: number;
  reason: ReturnReason;
  note: string;
  returnedAt: string;
}

export type ReturnResult = { kind: 'ok'; record: ReturnRecord } | { kind: 'not_found' };
