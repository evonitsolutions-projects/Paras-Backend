import type { Db } from '../../core/db.js';
import type { DashboardCounts, ExpiryRow, TodayStats } from './dashboard.types.js';

export interface DashboardRepository {
  counts(): Promise<DashboardCounts>;
  expiry(): Promise<ExpiryRow[]>;
  /** Trip/LR numbers for one assigned_date (YYYY-MM-DD) plus the all-time unassigned parcel count. */
  today(date: string): Promise<TodayStats>;
}

interface TodayRow { trips: number | string | null; loaded: number | string | null; waiting: number | string | null }

interface CountRow { parcels: number; staff: number; vehicles: number; customers: number }
interface ExpiryDbRow {
  vehical_id: number;
  vehicle_no: string;
  owner_name: string;
  rc_ex: string | null;
  rc_book: string | null;
  insurance_ex: string | null;
  insurance: string | null;
  license_ex: string | null;
  license: string | null;
  puc_ex: string | null;
  upload_puc: string | null;
}

/** Legacy zero dates ('0000-00-00') and NULLs become ''. */
const date = (v: string | null): string => (!v || v.startsWith('0000') ? '' : v.slice(0, 10));
const text = (v: string | null): string => v ?? '';

export function createMySqlDashboardRepository(db: Db): DashboardRepository {
  return {
    async counts() {
      const rows = await db.query<CountRow>(
        `SELECT (SELECT COUNT(parcel_id) FROM parcel) AS parcels,
                (SELECT COUNT(emp_id) FROM employee) AS staff,
                (SELECT COUNT(vehical_id) FROM add_vehical) AS vehicles,
                (SELECT COUNT(id) FROM add_customer) AS customers`,
      );
      const r = rows[0];
      return { parcels: Number(r?.parcels ?? 0), staff: Number(r?.staff ?? 0), vehicles: Number(r?.vehicles ?? 0), customers: Number(r?.customers ?? 0) };
    },
    async expiry() {
      const rows = await db.query<ExpiryDbRow>(
        `SELECT vehical_id, vehicle_no, owner_name, CAST(rc_ex AS CHAR) AS rc_ex, rc_book,
                CAST(insurance_ex AS CHAR) AS insurance_ex, insurance, CAST(license_ex AS CHAR) AS license_ex, license,
                CAST(puc_ex AS CHAR) AS puc_ex, upload_puc
           FROM add_vehical ORDER BY vehical_id`,
      );
      // Corrected mapping: each expiry date is paired with ITS OWN document (PHP crossed insurance/licence links).
      return rows.map((r) => ({
        id: r.vehical_id,
        vehicleNo: r.vehicle_no,
        ownerName: r.owner_name,
        rcEx: date(r.rc_ex),
        rcBook: text(r.rc_book),
        insuranceEx: date(r.insurance_ex),
        insurance: text(r.insurance),
        licenseEx: date(r.license_ex),
        license: text(r.license),
        pucEx: date(r.puc_ex),
        puc: text(r.upload_puc),
      }));
    },
    async today(date) {
      // parcel_status is varchar(3): compare with the string '1' like tripsheets.repository does (no implicit numeric cast).
      const rows = await db.query<TodayRow>(
        `SELECT (SELECT COUNT(DISTINCT fk_vehicle_id) FROM add_tripsheet WHERE assigned_date = ?) AS trips,
                (SELECT COUNT(*) FROM add_tripsheet WHERE assigned_date = ?) AS loaded,
                (SELECT COUNT(*) FROM parcel WHERE parcel_status = '1') AS waiting`,
        [date, date],
      );
      const r = rows[0];
      return { tripsToday: Number(r?.trips ?? 0), lrLoaded: Number(r?.loaded ?? 0), lrWaiting: Number(r?.waiting ?? 0) };
    },
  };
}
