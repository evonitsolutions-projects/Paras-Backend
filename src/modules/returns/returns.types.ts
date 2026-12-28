import type { ReturnReason } from '../driver/driver.types.js';

/** One parcel a driver brought back, with enough of the parcel to recognise it on the Returned Parcels page. */
export interface ReturnedParcel {
  id: number;
  parcelId: number;
  reason: ReturnReason;
  note: string;
  driverId: number;
  driverName: string;
  vehicleNo: string;
  assignedDate: string;
  returnedAt: string;
  /** Money the driver had already collected on this parcel (stays on record for the admin to settle). */
  collected: number;
  consignorName: string;
  consigneeName: string;
  toCity: string;
  total: number;
  /** True while the parcel is still unassigned (parcel_status 1); false once it went out on another trip. */
  unassigned: boolean;
}

export interface ReturnsListQuery {
  from?: string | undefined;
  to?: string | undefined;
  driverId?: number | undefined;
  reason?: ReturnReason | undefined;
  /** Restrict to these parcel ids (a manager sees only the parcels they entered). */
  parcelIds?: number[] | undefined;
  page: number;
  limit: number;
}

export interface ReturnDriverOption {
  id: number;
  name: string;
}
