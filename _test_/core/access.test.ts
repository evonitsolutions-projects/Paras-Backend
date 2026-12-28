import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { TRIP_ASSIGNER_ALLOWED, TRIP_ASSIGNER_ALLOWED_PATTERNS } from '../../src/core/access.js';
import { authCookie, buildTestApp, TEST_ADMIN, TEST_ASSIGNER } from '../helpers/testApp.js';
import { createMemoryCitiesRepository } from '../modules/cities/cities.memory.js';
import { createMemoryDashboardRepository } from '../modules/dashboard/dashboard.memory.js';
import { createMemoryMembersRepository } from '../modules/members/members.memory.js';
import { createMemoryDb, createMemoryParcelsRepository, makeParcel } from '../modules/parcels/parcels.memory.js';
import { createMemoryTripsheetsRepository } from '../modules/tripsheets/tripsheets.memory.js';
import { createMemoryVehiclesRepository, sampleVehicle } from '../modules/vehicles/vehicles.memory.js';

const FORBIDDEN = { error: { code: 'FORBIDDEN', message: 'You do not have permission to do this.' } };

const assignBody = {
  vehicleId: 1, parcelIds: [1], assignedDate: '2026-01-02', driverName: 'RAJU', hamali1: '', hamali2: '', diesel: 100, toll: 0, hamaliCharge: 50,
};

function setup() {
  const db = createMemoryDb({
    parcels: [makeParcel({ id: 1 }), makeParcel({ id: 2 })],
    vehicles: [{ id: 1, vehicleNo: 'KA01', ownerName: 'O', type: 'Tempo', mobile: '999' }],
  });
  const t = buildTestApp({
    repos: {
      dashboard: createMemoryDashboardRepository({ parcels: 2, staff: 0, vehicles: 1, customers: 0 }, [], db),
      parcels: createMemoryParcelsRepository(db),
      tripsheets: createMemoryTripsheetsRepository(db),
      vehicles: createMemoryVehiclesRepository([sampleVehicle({ id: 1 }), sampleVehicle({ id: 9, vehicleNo: 'X9' })]),
      members: createMemoryMembersRepository([]),
      cities: createMemoryCitiesRepository([{ id: 1, name: 'KHANAPUR' }]),
    },
  });
  const assigner = () => authCookie(t.container, TEST_ASSIGNER);
  const admin = () => authCookie(t.container, TEST_ADMIN);
  return { ...t, db, assigner, admin };
}

describe('trip_assigner route allow-list', () => {
  it('is exactly the mobile app surface', () => {
    expect([...TRIP_ASSIGNER_ALLOWED].sort()).toEqual(
      [
        'GET /auth/me', 'POST /auth/logout', 'POST /auth/change-password', 'GET /dashboard/today', 'GET /tripsheets/unassigned', 'GET /tripsheets/drivers', 'GET /tripsheets/employees',
        'GET /vehicles/available', 'POST /tripsheets', 'GET /tripsheets/trips', 'PUT /tripsheets/trip', 'GET /cities', 'POST /cities',
      ].sort(),
    );
    expect(TRIP_ASSIGNER_ALLOWED_PATTERNS.map((p) => p.label)).toEqual(['DELETE /tripsheets/:id', 'GET /parcels/:id']);
  });

  it('allows the listed routes', async () => {
    const { app, assigner, db } = setup();
    const me = await request(app).get('/api/auth/me').set('Cookie', assigner()).expect(200);
    expect(me.body.user.role).toBe('trip_assigner');
    await request(app).get('/api/dashboard/today').set('Cookie', assigner()).expect(200);
    const un = await request(app).get('/api/tripsheets/unassigned').set('Cookie', assigner()).expect(200);
    expect(un.body.map((p: { id: number }) => p.id).sort()).toEqual([1, 2]);
    const av = await request(app).get('/api/vehicles/available').set('Cookie', assigner()).expect(200);
    expect(av.body.length).toBeGreaterThan(0);
    const res = await request(app).post('/api/tripsheets').set('Cookie', assigner()).send(assignBody).expect(201);
    expect(res.body).toEqual({ assigned: [1], skipped: [] });
    expect(db.trips).toHaveLength(1);
    await request(app).post('/api/auth/logout').set('Cookie', assigner()).expect(204);
  });

  it('lets the assigner read one parcel, but not list, change or delete parcels', async () => {
    const { app, assigner } = setup();
    const one = await request(app).get('/api/parcels/1').set('Cookie', assigner()).expect(200);
    expect(one.body.id).toBe(1);
    await request(app).get('/api/parcels').set('Cookie', assigner()).expect(403, FORBIDDEN);
    await request(app).put('/api/parcels/1').set('Cookie', assigner()).send({}).expect(403, FORBIDDEN);
    await request(app).delete('/api/parcels/1').set('Cookie', assigner()).expect(403, FORBIDDEN);
  });

  it('allows the trip review, edit, remove, city and password routes', async () => {
    const { app, assigner, db } = setup();
    await request(app).post('/api/tripsheets').set('Cookie', assigner()).send(assignBody).expect(201);
    const trips = await request(app).get('/api/tripsheets/trips?from=2026-01-01&to=2026-01-31').set('Cookie', assigner()).expect(200);
    expect(trips.body.trips).toHaveLength(1);
    const upd = { vehicleId: 1, assignedDate: '2026-01-02', driverName: 'NEW', hamali1: '', hamali2: '', diesel: 1, toll: 0, hamaliCharge: 1 };
    await request(app).put('/api/tripsheets/trip').set('Cookie', assigner()).send(upd).expect(200);
    await request(app).delete(`/api/tripsheets/${db.trips[0]!.id}`).set('Cookie', assigner()).expect(200);
    expect(db.trips).toHaveLength(0);
    const cities = await request(app).get('/api/cities').set('Cookie', assigner()).expect(200);
    expect(cities.body).toHaveLength(1);
    await request(app).post('/api/cities').set('Cookie', assigner()).send({ name: 'Nandgad' }).expect(201);
    await request(app).post('/api/cities').set('Cookie', assigner()).send({ name: 'nandgad' }).expect(409);
    await request(app).post('/api/auth/change-password').set('Cookie', assigner()).send({ currentPassword: 'assigner-password', newPassword: 'another-pass-1' }).expect(204);
  });

  it('also works with a bearer token from the mobile login', async () => {
    const { app } = setup();
    const login = await request(app).post('/api/auth/login').set('X-Client', 'mobile').send({ email: TEST_ASSIGNER.email, password: TEST_ASSIGNER.password }).expect(200);
    const auth = `Bearer ${login.body.token as string}`;
    await request(app).get('/api/tripsheets/unassigned').set('Authorization', auth).expect(200);
    const res = await request(app).get('/api/parcels').set('Authorization', auth).expect(403);
    expect(res.body).toEqual(FORBIDDEN);
  });

  it('403 FORBIDDEN for everything else (before any handler runs)', async () => {
    const { app, assigner, db } = setup();
    const denied: Array<[string, string]> = [
      ['get', '/api/parcels'],
      ['get', '/api/parcels/1/x'],
      ['get', '/api/parcels/1a'],
      ['put', '/api/parcels/1'],
      ['delete', '/api/parcels/1'],
      ['post', '/api/parcels'],
      ['delete', '/api/vehicles/1'],
      ['get', '/api/vehicles'],
      ['get', '/api/vehicles/1'],
      ['get', '/api/members'],
      ['get', '/api/dashboard'],
      ['get', '/api/dashboard/expiry'],
      ['get', '/api/tripsheets'],
      ['get', '/api/tripsheets/vehicle/1'],
      ['put', '/api/cities/1'],
      ['delete', '/api/cities/1'],
      ['get', '/api/tripsheets/1'],
      ['delete', '/api/tripsheets/trips'],
      ['delete', '/api/tripsheets/trip'],
      ['delete', '/api/tripsheets/1/x'],
      ['delete', '/api/tripsheets/1a'],
      ['delete', '/api/tripsheets/-1'],
      ['delete', '/api/Tripsheets/1'],
      ['put', '/api/tripsheets/1'],
      ['put', '/api/tripsheets/trips'],
      ['post', '/api/tripsheets/trip'],
      ['post', '/api/tripsheets/trips'],
      ['put', '/api/cities'],
      ['get', '/api/tripsheets/vehicles'],
      ['get', '/api/employees'],
      ['get', '/api/reports/tripsheets'],
      ['post', '/api/sms'],
      ['get', '/api/no-such-module'],
      // wrong method on an allowed path
      ['post', '/api/dashboard/today'],
      ['delete', '/api/tripsheets'],
      ['post', '/api/vehicles/available'],
      // Express routes paths case-insensitively; the allow-list must not be bypassed that way.
      ['get', '/api/DASHBOARD'],
      ['get', '/api/Parcels'],
    ];
    for (const [method, url] of denied) {
      const res = await (request(app) as unknown as Record<string, (u: string) => request.Test>)[method]!(url).set('Cookie', assigner()).send({});
      expect(res.status, `${method.toUpperCase()} ${url}`).toBe(403);
      expect(res.body, `${method.toUpperCase()} ${url}`).toEqual(FORBIDDEN);
    }
    expect(db.trips).toHaveLength(0);
  });

  it('a trip_assigner who logged in on the web is restricted the same way', async () => {
    const { agent } = setup();
    const api = await agent(TEST_ASSIGNER);
    await api.get('/api/dashboard/today').expect(200);
    await api.get('/api/members').expect(403);
  });

  it('unauthenticated requests are still 401, not 403', async () => {
    const { app } = setup();
    await request(app).get('/api/parcels').expect(401);
    await request(app).get('/api/dashboard/today').expect(401);
  });

  it('admins keep full access (allowed routes and the rest)', async () => {
    const { app, admin } = setup();
    for (const url of ['/api/auth/me', '/api/dashboard/today', '/api/tripsheets/unassigned', '/api/vehicles/available', '/api/parcels', '/api/members', '/api/dashboard', '/api/tripsheets']) {
      const res = await request(app).get(url).set('Cookie', admin());
      expect(res.status, url).toBe(200);
    }
    await request(app).post('/api/tripsheets').set('Cookie', admin()).send(assignBody).expect(201);
    await request(app).delete('/api/vehicles/9').set('Cookie', admin()).expect(204);
    // Unknown routes stay 404 for admins.
    await request(app).get('/api/no-such-module').set('Cookie', admin()).expect(404);
  });
});
