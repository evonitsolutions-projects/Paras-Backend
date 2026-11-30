import type { Parcel } from '../parcels/parcels.types.js';
import type { Tripsheet } from '../tripsheets/tripsheets.types.js';

/** One add_tripsheet row joined with its parcel and vehicle number. */
export interface TripLineRow { trip: Tripsheet; parcel: Parcel; vehicleNo: string }

export interface ReportVehicle { id: number; vehicleNo: string; ownerName: string }

export interface LineAmounts { paid: number; toPay: number; status: 'To Pay' | 'Paid' }

export interface TripLine extends LineAmounts { trip: Tripsheet; parcel: Parcel }

export interface DayBookSummary { from: string; to: string; totalParcels: number; totalPackages: number; totalAmount: number }

export interface DayBookDetail {
  from: string;
  to: string;
  totals: { count: number; packages: number; amount: number };
  rows: Parcel[];
}

export interface VehicleTripSummary { vehicleId: number; vehicleNo: string; totalParcels: number; totalAmount: number; date: string }

export interface TripDetail {
  from: string;
  to: string;
  header: { vehicleNo: string; owner: string; driver: string; hamali1: string; hamali2: string; diesel: number; toll: number; hamaliCharge: number };
  lines: TripLine[];
  crossTotal: number;
  /** Sum of parcels whose status is To Pay (1). */
  toPayTotal: number;
  /** Sum of the remaining (Paid) parcels. */
  paidTotal: number;
  /** Paid + To Pay. */
  total: number;
  hamaliDiesel: number;
  crossToll: number;
  mainTotal: number;
}

export interface IndividualReport {
  name: string;
  from: string;
  to: string;
  rows: Parcel[];
  totals: { parcels: number; packages: number; amount: number; paid: number; toPay: number };
}

export interface DestinationReport { from: string; to: string; places: string[]; lines: TripLine[] }

export interface NewDestinationRow extends LineAmounts { parcel: Parcel; actAmt: number }

export interface NewDestinationReport {
  from: string;
  to: string;
  places: string[];
  rows: NewDestinationRow[];
  totals: { cross: number; act: number; paid: number; toPay: number };
}

export interface CrossReport { name: string; from: string; to: string; rows: Parcel[]; total: number }
