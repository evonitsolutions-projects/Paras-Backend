/** The four numeric tiles of home.php. */
export interface DashboardCounts { parcels: number; staff: number; vehicles: number; customers: number }

/** One row of the "Expiry Details" tile (view_expiry). Dates are YYYY-MM-DD or '' ; file fields are stored relative paths or ''. */
export interface ExpiryRow {
  id: number;
  vehicleNo: string;
  ownerName: string;
  rcEx: string;
  rcBook: string;
  insuranceEx: string;
  insurance: string;
  licenseEx: string;
  license: string;
  pucEx: string;
  puc: string;
}

/** Repository part of GET /dashboard/today (for one calendar date). */
export interface TodayStats {
  /** Distinct vehicles with at least one add_tripsheet row assigned on the date. */
  tripsToday: number;
  /** add_tripsheet rows (one per parcel/LR) assigned on the date. */
  lrLoaded: number;
  /** Parcels still waiting for a trip (parcel_status 1), any date. */
  lrWaiting: number;
}

/** GET /api/dashboard/today. `date` is the server-local date (YYYY-MM-DD) the counts are for. */
export interface TodaySummary extends TodayStats {
  date: string;
}
