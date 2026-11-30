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
