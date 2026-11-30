/** add_vehical.available_status: 1 = Available, 2 = Not Available. */
export type AvailableStatus = 1 | 2;

export type DocKey = 'rcBook' | 'license' | 'insurance' | 'puc';
export const DOC_KEYS: readonly DocKey[] = ['rcBook', 'license', 'insurance', 'puc'];

/** Stored document file names (inside UPLOAD_DIR/vehicles); '' = none. */
export type VehicleDocs = Record<DocKey, string>;

/** API shape of an `add_vehical` row (mirrors frontend src/types/vehicle.ts). */
export interface Vehicle extends VehicleDocs {
  id: number;
  vehicleNo: string;
  chesisNo: string;
  ownerName: string;
  type: string;
  brand: string;
  mobile: string;
  capacity: string;
  registerDate: string;
  availableStatus: AvailableStatus;
  rcEx: string;
  licenseEx: string;
  insuranceEx: string;
  pucEx: string;
}

export type VehicleFields = Omit<Vehicle, 'id' | DocKey>;
export type VehicleInput = Omit<Vehicle, 'id'>;

export interface VehicleType {
  id: number;
  name: string;
}

export interface VehicleFilter {
  from?: string | undefined;
  to?: string | undefined;
  availableStatus?: AvailableStatus | undefined;
}

/** One row of the view_expiry page (document links mapped correctly, unlike the PHP). */
export interface VehicleExpiry {
  id: number;
  vehicleNo: string;
  ownerName: string;
  rcEx: string;
  insuranceEx: string;
  licenseEx: string;
  pucEx: string;
  rcBook: string;
  insurance: string;
  license: string;
  puc: string;
}

export type UploadedDocs = Partial<VehicleDocs>;
