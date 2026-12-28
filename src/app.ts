import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { Router, type Express } from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import type { Container } from './container.js';
import { authorizeRole } from './core/access.js';
import { errorHandler, notFound } from './core/middleware.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { healthRoutes } from './modules/health/health.routes.js';
import { dashboardRoutes } from './modules/dashboard/dashboard.routes.js';
import { membersRoutes } from './modules/members/members.routes.js';
import { materialsRoutes } from './modules/materials/materials.routes.js';
import { citiesRoutes } from './modules/cities/cities.routes.js';
import { groupsRoutes } from './modules/groups/groups.routes.js';
import { departmentsRoutes } from './modules/departments/departments.routes.js';
import { positionsRoutes } from './modules/positions/positions.routes.js';
import { employeesRoutes } from './modules/employees/employees.routes.js';
import { attendanceRoutes } from './modules/attendance/attendance.routes.js';
import { advancesRoutes } from './modules/advances/advances.routes.js';
import { salaryRoutes } from './modules/salary/salary.routes.js';
import { parcelsRoutes } from './modules/parcels/parcels.routes.js';
import { tripsheetsRoutes } from './modules/tripsheets/tripsheets.routes.js';
import { vehiclesRoutes } from './modules/vehicles/vehicles.routes.js';
import { smsRoutes } from './modules/sms/sms.routes.js';
import { reportsRoutes } from './modules/reports/reports.routes.js';
import { lookupRoutes } from './modules/lookup/lookup.routes.js';
import { driverRoutes } from './modules/driver/driver.routes.js';
import { auditRoutes } from './modules/audit/audit.routes.js';
import { returnsRoutes } from './modules/returns/returns.routes.js';

/** Protected module routers: each is mounted at /api/<path> behind requireAuth. */
export const MODULE_MOUNTS: ReadonlyArray<{ path: string; routes: (c: Container) => Router }> = [
  { path: 'dashboard', routes: dashboardRoutes },
  { path: 'members', routes: membersRoutes },
  { path: 'materials', routes: materialsRoutes },
  { path: 'cities', routes: citiesRoutes },
  { path: 'groups', routes: groupsRoutes },
  { path: 'departments', routes: departmentsRoutes },
  { path: 'positions', routes: positionsRoutes },
  { path: 'employees', routes: employeesRoutes },
  { path: 'attendance', routes: attendanceRoutes },
  { path: 'advances', routes: advancesRoutes },
  { path: 'salary', routes: salaryRoutes },
  { path: 'parcels', routes: parcelsRoutes },
  { path: 'tripsheets', routes: tripsheetsRoutes },
  { path: 'vehicles', routes: vehiclesRoutes },
  { path: 'sms', routes: smsRoutes },
  { path: 'reports', routes: reportsRoutes },
  { path: 'lookup', routes: lookupRoutes },
  { path: 'driver', routes: driverRoutes },
  { path: 'audit', routes: auditRoutes },
  { path: 'returns', routes: returnsRoutes },
];

export function createApp(c: Container): Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 'loopback');

  app.use(helmet());
  app.use(cors({ origin: c.env.CORS_ORIGIN, credentials: true, exposedHeaders: ['Content-Disposition'] }));
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));
  app.use(cookieParser());
  if (c.env.NODE_ENV !== 'test') app.use(pinoHttp({ logger: c.logger }));

  const api = Router();
  // Public routes.
  api.use('/health', healthRoutes(c));
  api.use('/auth', authRoutes(c));
  // Everything below requires a session (cookie or bearer), then a role that may use the route:
  // admins have full access, trip_assigners only the mobile-app routes (core/access.ts).
  api.use(c.requireAuth);
  api.use(authorizeRole);
  for (const m of MODULE_MOUNTS) api.use(`/${m.path}`, m.routes(c));

  app.use('/api', api);
  app.use(notFound);
  app.use(errorHandler(c.logger));
  return app;
}
