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
