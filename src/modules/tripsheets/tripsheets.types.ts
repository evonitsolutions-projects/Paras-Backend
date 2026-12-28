import type { Parcel } from '../parcels/parcels.types.js';

/** API shape of an `add_tripsheet` row (mirrors frontend src/types/tripsheet.ts). */
export interface Tripsheet {
  id: number;
  vehicleId: number;
  parcelId: number;
  assignedDate: string;
  driverName: string;
  hamali1: string;
  hamali2: string;
  diesel: number;
  toll: number;
  hamaliCharge: number;
}

/** A driver the trip form can pick: an employee with position Driver or a driver login. `name` is what trips store in driverName. */
export interface DriverOption {
  id: number;
  name: string;
}

/** What the Assign form submits. */
export interface AssignInput {
  vehicleId: number;
  parcelIds: number[];
  assignedDate: string;
  driverName: string;
  hamali1: string;
  hamali2: string;
  diesel: number;
  toll: number;
  hamaliCharge: number;
}

export interface AssignResult {
  /** Parcel ids that got a tripsheet row (and parcel_status 2). */
  assigned: number[];
  /** Ids skipped: already on a trip, or no such parcel. */
  skipped: number[];
}

/** One row of view_tripsheet: a vehicle with everything ever assigned to it. */
export interface VehicleTripTotal {
  vehicleId: number;
  vehicleNo: string;
  type: string;
  ownerMobile: string;
  totalPackages: number;
  totalAmount: number;
}

/** Raw join row the repository returns for the totals (aggregated in the service). */
export interface VehicleTripRow {
  vehicleId: number;
  vehicleNo: string;
  type: string;
  ownerMobile: string;
  noOfPackage: string;
  total: number;
}

export interface TripWithParcel extends Tripsheet {
  parcel: Parcel;
}

/** What the trip edit form submits: identifies the trip by (vehicleId, assignedDate) and replaces its shared fields. */
export interface TripUpdateInput {
  vehicleId: number;
  assignedDate: string;
  driverName: string;
  hamali1: string;
  hamali2: string;
  diesel: number;
  toll: number;
  hamaliCharge: number;
}

/** A tripsheet row joined with its parcel and vehicle number (repository output for the grouped trips list). */
export interface TripRowWithVehicle extends TripWithParcel {
  vehicleNo: string;
}

/** One parcel (LR) on a trip. */
export interface TripParcel {
  /** add_tripsheet.id: what DELETE /tripsheets/:id takes to remove the parcel from the trip. */
  tripsheetId: number;
  lrNo: number;
  date: string;
  consignor: string;
  consignee: string;
  fromCity: string;
  toCity: string;
  material: string;
  packages: number;
  total: number;
  amtPaid: number;
  amtPending: number;
  statusOfAmount: number;
}

/** A trip = all add_tripsheet rows of one vehicle on one assigned date. */
export interface Trip {
  vehicleId: number;
  vehicleNo: string;
  assignedDate: string;
  driverName: string;
  hamali1: string;
  hamali2: string;
  diesel: number;
  toll: number;
  hamaliCharge: number;
  totalPackages: number;
  totalAmount: number;
  parcels: TripParcel[];
}
