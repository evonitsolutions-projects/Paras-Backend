import { describe, expect, it } from 'vitest';
import { createContainer } from '../../../src/container.js';
import { createDashboardService } from '../../../src/modules/dashboard/dashboard.service.js';
import { testEnv } from '../../helpers/testApp.js';
import { createMemoryDb, makeParcel } from '../parcels/parcels.memory.js';
import type { TripRecord } from '../tripsheets/tripsheets.memory.js';
import { createMemoryDashboardRepository } from './dashboard.memory.js';

const trip = (id: number, vehicleId: number, parcelId: number, assignedDate: string): TripRecord => ({
  id, vehicleId, parcelId, assignedDate, driverName: 'D', hamali1: '', hamali2: '', diesel: 0, toll: 0, hamaliCharge: 0,
});

function setup(now: Date) {
  const db = createMemoryDb({
    parcels: [makeParcel({ id: 1, parcelStatus: 2 }), makeParcel({ id: 2, parcelStatus: 2 }), makeParcel({ id: 3, parcelStatus: 2 }),
      makeParcel({ id: 4, parcelStatus: 1 }), makeParcel({ id: 5, parcelStatus: 1, date: '2020-01-01' })],
    trips: [trip(1, 10, 1, '2026-03-05'), trip(2, 10, 2, '2026-03-05'), trip(3, 11, 3, '2026-03-05'), trip(4, 12, 9, '2026-03-04')],
  });
  const ctx = createContainer({ env: testEnv(), repos: { dashboard: createMemoryDashboardRepository(undefined, undefined, db) } });
  return createDashboardService(ctx, () => now);
}

describe('dashboard service: today', () => {
  it('counts distinct vehicles and rows assigned today, and all unassigned parcels', async () => {
    const svc = setup(new Date(2026, 2, 5, 9, 30)); // local time 2026-03-05 09:30
    await expect(svc.today()).resolves.toEqual({ date: '2026-03-05', tripsToday: 2, lrLoaded: 3, lrWaiting: 2 });
  });

  it('uses the server-local calendar date (not UTC) and zero-fills a day with no trips', async () => {
    const svc = setup(new Date(2026, 2, 6, 0, 5)); // 00:05 local on 2026-03-06
    await expect(svc.today()).resolves.toEqual({ date: '2026-03-06', tripsToday: 0, lrLoaded: 0, lrWaiting: 2 });
  });
});
