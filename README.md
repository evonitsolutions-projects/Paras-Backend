# Paras Roadlines API (backend)

Express 4 + TypeScript (strict, ESM) API replacing the legacy PHP app. It uses the **existing MySQL schema
unchanged** (shared with the PHP app until cutover): no ORM, no renames, parameterized SQL only.

## Setup

Requirements: Node 20+, MySQL 8 / MariaDB with the `parasroadslines_db` database.

```bash
cd backend
npm install
cp .env.example .env          # then set JWT_SECRET (and DB_* for your MySQL)
# apply 001 (widens admin.password for bcrypt), then hash existing plaintext passwords once:
mysql -uroot parasroadslines_db < migrations/001_hash_admin.sql
mysql -uroot parasroadslines_db < migrations/002_group_members_and_parcel_widths.sql
mysql -uroot parasroadslines_db < migrations/003_admin_role.sql   # admin.role
mysql -uroot parasroadslines_db < migrations/004_emp_password.sql  # admin -> emp_password; REQUIRED for this version
mysql -uroot parasroadslines_db < migrations/005_driver_payment.sql  # new table driver_payment (driver app); REQUIRED for /api/driver
mysql -uroot parasroadslines_db < migrations/006_audit_log.sql     # new table audit_log (manager change log); REQUIRED for managers and /api/audit
npm run db:hash-admin                 # hashes plaintext passwords; the PHP login then stops working for them
npm run dev                   # http://localhost:4000/api/health
```

### With Docker

```bash
docker compose up -d --build   # db (MySQL 8, host port 3307), phpMyAdmin :8082, api :4000
```

The `db` container runs `migrations/000_schema.sql` (structure only), `001_hash_admin.sql`, `002_group_members_and_parcel_widths.sql`, `003_admin_role.sql` and `004_emp_password.sql` on first start.
Import a full legacy dump into an empty database **before** running the migrations (it creates a table named `admin`).
To work with real data, import the full dump into it (phpMyAdmin, or
`docker compose exec -T db mysql -uroot -prootpass parasroadslines_db < dump.sql`, then re-run 001).
A schema-only DB has no admin: create one with
`ADMIN_EMAIL=admin@example.test ADMIN_PASSWORD='...' npm run db:hash-admin` (with `.env` pointing at the DB).
To run the API on the host against the compose DB, set `DB_PORT=3307` and `DB_PASSWORD=rootpass` in `.env`.

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | `tsx watch src/server.ts` (pretty logs) |
| `npm run build` / `npm start` | compile `src` to `dist/` / run `dist/server.js` |
| `npm run typecheck` | `tsc --noEmit` over src, tests and scripts |
| `npm run lint` | eslint + typescript-eslint |
| `npm test` | vitest (watch); `npm test -- --run` for a single run |
| `npm run test:int` | repository integration tests against the MySQL in `.env` (`RUN_DB_TESTS=1`) |
| `npm run db:hash-admin` | one-time bcrypt of plaintext `admin.password` values (idempotent) |
| `npm run db:create-user -- --username <u> --role <admin\|trip_assigner\|driver\|manager> [--emp-id <id>]` | create a login user with a role; password from `NEW_USER_PASSWORD` or a hidden prompt (never argv), bcrypt-hashed; `--emp-id` required unless admin; refuses an existing username |

## Environment variables

| Name | Default | Notes |
| --- | --- | --- |
| `NODE_ENV` | development | `development` / `test` / `production` |
| `PORT` | 4000 | |
| `LOG_LEVEL` | info | pino level |
| `DB_HOST` `DB_PORT` `DB_USER` `DB_PASSWORD` `DB_NAME` | 127.0.0.1 / 3306 / root / '' / required | |
| `DB_CONNECTION_LIMIT` | 10 | pool size |
| `JWT_SECRET` | required | >= 32 chars; `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `JWT_EXPIRES_IN` | 8h | `30m`, `8h`, `7d`; also the cookie max-age |
| `COOKIE_SECURE` | false | `true` behind HTTPS |
| `BCRYPT_ROUNDS` | 10 | 4..15 |
| `CORS_ORIGIN` | http://localhost:5173 | comma-separated allow-list; credentials enabled |
| `UPLOAD_DIR` | ./uploads | outside any web root; served only via authed routes |
| `LEGACY_UPLOAD_ROOT` | empty | optional absolute path of the legacy PHP app's `uploads` directory; documents stored as `./uploads/vehicle/...` are served from it (path-traversal and symlink guarded). Unset or missing file: 404 "Document file is not available on this server" |
| `MAX_UPLOAD_MB` | 5 | per file |
| `SMS_ENABLED` `SMS_GATEWAY_URL` `SMS_AUTH_KEY` `SMS_SENDER_ID` | false / '' | gateway adapter is off by default (messages are only logged to `sent_sms`) |

Env is validated with zod at startup (`src/config/env.ts`); a bad value stops the server with a readable list.

## Structure

```
src/
  config/      env.ts (zod env), logger.ts (pino; silent in tests)
  core/        db.ts        Db { query, exec, tx, close } over a mysql2 pool (dateStrings: true)
               errors.ts    AppError + BadRequest/Unauthorized/Forbidden/NotFound/Conflict/PayloadTooLarge/Validation
               http.ts      asyncHandler, ok/created/noContent, idParams, parseId
               validate.ts  validate({ body, query, params }) zod middleware (replaces req.* with parsed data)
               auth.ts      JWT TokenService, AUTH_COOKIE, authCookieOptions, requireAuth (sets req.user = { id, email, role })
               roles.ts     ROLES ('admin' | 'trip_assigner' | 'driver' | 'manager'), roleSchema, isRole: the single list of roles
               access.ts    authorizeRole + TRIP_ASSIGNER_ALLOWED (route allow-list per role)
               dates.ts     localYmd: server-local YYYY-MM-DD
               upload.ts    createUpload (multer, ext+mime allow-list, size limit, random names), resolveUploadPath
               pagination.ts createPagination (allow-listed ORDER BY), pageResult -> { rows, total, page, limit }
               convert.ts   toNumber / toDbNumber for legacy varchar money columns
               middleware.ts notFound + errorHandler
  modules/<name>/  <name>.routes.ts .controller.ts .service.ts .repository.ts .schema.ts .types.ts
  container.ts builds repositories (MySQL or injected) -> services; createContainer({ env, db?, repos? })
  app.ts       createApp(container): helmet, cors, json, cookies, pino-http, /api/health, /api/auth, requireAuth, modules, 404, errors
  server.ts    dotenv -> env -> pool -> container -> listen; graceful shutdown
_test_/        mirrors src; helpers/testApp.ts, helpers/db.ts; integration/*.int.test.ts (gated)
migrations/    000_schema.sql (dump structure), 001_hash_admin.sql, 002_group_members_and_parcel_widths.sql, 003_admin_role.sql, 004_emp_password.sql,
               scripts/hash-admin.ts, scripts/create-user.ts
uploads/       runtime files (gitignored)
```

### API conventions

- Base path `/api`. Public: `GET /api/health`, `POST /api/auth/login`, `POST /api/auth/logout`.
  Everything else requires the `prl_token` httpOnly cookie or `Authorization: Bearer <jwt>` (401 otherwise, including unknown `/api` paths).
- Success bodies are the resource itself (no envelope). Lists that page return `{ rows, total, page, limit }`.
- Errors: `{ "error": { "code", "message", "details?" } }`. Validation 422 (`details: [{ path: 'body.name', message }]`),
  auth 401, missing 404, duplicates 409, bad JSON 400, oversize upload 413, anything else opaque 500 (logged).
- Deletes use `DELETE`. Money/number varchar columns are numbers in the API (`core/convert.ts`).
- Dates are `YYYY-MM-DD` strings.

### Auth

| Method | Path | Purpose |
| --- | --- | --- |
| POST | /api/auth/login | `{ email, password }` (`username` accepted as alias) -> `{ user }` + cookie. Limited to 20 attempts per 15 minutes per client address, then **429** `TOO_MANY_REQUESTS` (not applied under `NODE_ENV=test`) |
| POST | /api/auth/logout | clears cookie, 204 |
| GET | /api/auth/me | `{ user: { id, email, username, role } }` |
| POST | /api/auth/change-password | session, any role. `{ currentPassword, newPassword }` (new: 8-200 chars, different from current) -> 204. Wrong current -> **400** `INVALID_CURRENT_PASSWORD` "Current password is incorrect" (deliberately not 401, so clients do not treat it as an expired session); bad new password -> 422 |

Mobile / native clients (no cookie jar): send `X-Client: mobile` on login to also get `{ user, token }`
(the cookie is still set; without the header the body is unchanged), then send `Authorization: Bearer <token>`
on every request. The cookie wins when both are present; malformed/invalid/expired bearer -> 401. Logout is
cookie-only, so mobile clients just discard the token (it stays valid until `JWT_EXPIRES_IN`).

### Logins, roles and the trip assigner app

All login passwords live in `emp_password` (migration `004_emp_password.sql`, the renamed `admin` table):
`id, emp_id, username, password, role`.

| role | emp_id | can use |
|---|---|---|
| `admin` | NULL (not an employee) | everything |
| `trip_assigner` | `employee.emp_id` | the mobile app routes |
| `driver` | `employee.emp_id` | `me`, `logout`, `change-password` and the driver app routes under `/api/driver` (below) |
| `manager` | `employee.emp_id` | the web app, limited to parcels, the Day Book report and the parcel form lookups (below) |

Back up the database, then apply 001, 003 and 004 **before** deploying this version. A read-only view named `admin`
(admin rows, `username` shown as `email`) keeps the legacy PHP login query working for admins with plaintext passwords.

Employee logins are managed with the employee, and the server decides them:

- **Role:** a department or position named like `DRIVER` gives a `driver` login, like `Trip Sheet Assigner` a
  `trip_assigner` login, like `Manager` a `manager` login (department first). An existing login keeps its role until either one changes.
- **Username:** the employee's email.
- **Password:** `POST`/`PUT /api/employees` accept `loginPassword`. No password means no new login, or keeps the
  current one.
- Moving an employee to a department and position that need no login removes it, as does deleting the employee.
  Tokens already issued last until `JWT_EXPIRES_IN`.

Responses carry `login: { username, role } | null`, never a password. `npm run db:create-user` remains for admins
and hand-made logins.

### Driver app (`/api/driver`)

Login with `X-Client: driver` is allowed only for `driver` (403 `ROLE_NOT_ALLOWED` otherwise) and returns `{ user, token }`.
A driver's trips are found by **name**: `add_tripsheet.driverName` equals the employee's first + last name (trimmed,
case-insensitive, repeated spaces collapsed). A login with no linked employee gets 403 `NO_EMPLOYEE`.

| route | what |
|---|---|
| `GET /api/driver/me` | profile of the linked employee |
| `GET /api/driver/dashboard` | `trips` (today's vehicle and route: one entry per vehicle with its destination stops), plus last 7 days: parcels, delivered, pending, amount due, and today's cash / UPI collected |
| `GET /api/driver/parcels?from&to&status=all\|pending\|done` | parcels on the driver's trips (default last 7 days, max 31) with `due` / `paid` |
| `GET /api/driver/parcels/:id` | one parcel of the driver's, with its payments (404 for anyone else's) |
| `POST /api/driver/parcels/:id/payments` | multipart `mode` (`cash`\|`upi`), `amount`, `transactionNo`, `screenshot` (jpg/png). UPI needs a transaction number or a screenshot. Part payments allowed; more than the amount due is 422 |
| `GET /api/driver/payments/:id/screenshot` | the screenshot (its driver, or an admin) |

A payment is stored in `driver_payment` (migration 005) and, in the same transaction, `parcel.amt_paid`, `amt_pending`,
`status_of_amount` (2 once fully paid) and `isPaid` are updated. A parcel the consignor already paid (status 2) has nothing due.
Screenshots live in `<UPLOAD_DIR>/payments`, outside the web root.

Login still takes `{ email | username, password }`; the value is matched against `emp_password.username`.

- The JWT carries `role`; `req.user.role`. Tokens issued before roles existed (no `role` claim) count as `admin`;
  a token with an unknown role is 401. `admin.role` values the API does not know are refused at login (403).
- Login with `X-Client: mobile` (the trip assigner app) is allowed **only** for `trip_assigner`; any other role gets
  `403 { error: { code: 'ROLE_NOT_ALLOWED', message: 'This app is only for trip sheet assigners.' } }`, no cookie,
  no token. Wrong credentials stay 401 `INVALID_CREDENTIALS` (checked first). A `trip_assigner` may log in on the web too.
- After `requireAuth`, `authorizeRole` (`src/core/access.ts`) leaves admins unrestricted and limits a `trip_assigner`
  to exactly: `GET /api/auth/me`, `POST /api/auth/logout`, `POST /api/auth/change-password`, `GET /api/dashboard/today`,
  `GET /api/tripsheets/unassigned`, `GET /api/tripsheets/drivers`, `GET /api/vehicles/available`, `POST /api/tripsheets`, `GET /api/tripsheets/trips`,
  `PUT /api/tripsheets/trip`, `DELETE /api/tripsheets/:id` (digits only), `GET /api/cities`, `POST /api/cities`, `GET /api/parcels/:id` (digits only).
  Everything else (including unknown paths and case variants such as `/api/DASHBOARD`) is
  `403 { error: { code: 'FORBIDDEN', message: 'You do not have permission to do this.' } }`.
- The role is read from the token, so a role change takes effect at the next login (old tokens live until `JWT_EXPIRES_IN`).

| Method | Path | Purpose |
| --- | --- | --- |
| GET | /api/tripsheets/trips | `?from&to` (YYYY-MM-DD; default last 7 days ending today; max 31 days inclusive, else 422) -> `{ from, to, trips: [{ vehicleId, vehicleNo, assignedDate, driverName, hamali1, hamali2, diesel, toll, hamaliCharge, totalPackages, totalAmount, parcels: [{ tripsheetId, lrNo, date, consignor, consignee, fromCity, toCity, material, packages, total, amtPaid, amtPending, statusOfAmount }] }] }`; a trip = rows of one vehicle on one assigned date, newest first. All trips are listed (add_tripsheet stores no assigner) |
| PUT | /api/tripsheets/trip | `{ vehicleId, assignedDate, driverName, hamali1, hamali2, diesel, toll, hamaliCharge }` (assign rules) updates every row of that vehicle + date in one transaction -> the updated trip (same shape as above); 404 `Trip not found` when none. Vehicle and date identify the trip and cannot be changed |
| DELETE | /api/tripsheets/:id | removes one parcel from its trip and resets `parcel_status` to 1 (same as cancel) -> `{ parcelId }`; 404 if missing |
| POST | /api/cities | `{ name }` (1-30 chars) -> 201 `{ id, name }`; case-insensitive duplicate -> 409 CONFLICT "Place Already Exist" (the web app relies on this text; the mobile app shows "City already exists") |
| GET | /api/dashboard/today | `{ date: 'YYYY-MM-DD', tripsToday, lrLoaded, lrWaiting }` (numbers), all roles |

`tripsToday` = distinct vehicles with `add_tripsheet` rows whose `assigned_date` is `date`; `lrLoaded` = those rows
(one per parcel/LR); `lrWaiting` = parcels with `parcel_status` 1 (unassigned, any date). `date` is the **server-local**
date of the Node process (same as the web/mobile assign forms, which default `assignedDate` to the device's local date),
not MySQL `CURDATE()` (the DB container runs in UTC). Run the API with `TZ=Asia/Kolkata` if the host is not in IST.

Passwords are bcrypt. **Legacy plaintext upgrade**: if `admin.password` is not a bcrypt hash (migration not run yet),
login compares it in constant time and, on success, replaces it with a bcrypt hash. If the column is still
`varchar(10)` the update fails, is logged as a warning, and the login still succeeds. Once hashed, the legacy PHP
login (plaintext compare) stops working for that admin; run the migration at cutover or keep PHP admins separate.

## Adding / implementing a module

Every module has a stub already wired in `container.ts` and `app.ts` (mounted at `/api/<name>` behind
`requireAuth`). Implement it by editing **only** `src/modules/<name>/` and `_test_/modules/<name>/`:

1. `<name>.types.ts` - API DTOs (match `frontend/src/types`).
2. `<name>.schema.ts` - zod schemas for body/query/params.
3. `<name>.repository.ts` - add methods to `interface <Name>Repository`; implement them in
   `createMySql<Name>Repository(db)` with `?` placeholders; convert varchar numbers with `toNumber`/`toDbNumber`;
   use `db.tx(async (q) => ...)` for multi-statement writes.
4. `<name>.service.ts` - add methods to `interface <Name>Service`; implement in `create<Name>Service(ctx)` using
   `ctx.repos.<name>`; throw `NotFoundError` / `ConflictError` / `ValidationError`.
5. `<name>.controller.ts` - thin: read validated `req.body/query/params`, call `c.services.<name>`, respond with `ok/created/noContent`.
6. `<name>.routes.ts` - `r.get('/', validate({ query }), asyncHandler(ctl.list))`, etc.
7. Tests: `_test_/modules/<name>/<name>.memory.ts` (in-memory repository), `<name>.service.test.ts`
   (`createContainer({ env: testEnv(), repos: { <name>: memory } }).services.<name>`), `<name>.routes.test.ts`
   (`buildTestApp({ repos })` + `await agent()`), and `_test_/integration/<name>.int.test.ts` gated by `RUN_DB_TESTS`.

A brand-new module (not in the list) additionally needs a line in `Repos`/`Services`/`mysqlRepos`/`services`
in `container.ts` and in `MODULE_MOUNTS` in `app.ts`.

Imports use the `.js` extension (`import { x } from './x.js'`) because the project is native ESM (NodeNext).

## Tests

- `npm test -- --run`: unit + route tests. No database needed: routes run on the real Express app with
  hand-written in-memory repositories (no SQL mocking).
- `npm run test:int`: repository SQL against a real MySQL (uses `backend/.env`; apply `000` and `001` first, e.g.
  `docker compose up -d db` and `DB_PORT=3307 DB_PASSWORD=rootpass`). Without `RUN_DB_TESTS=1` these suites are
  reported as **skipped**. Integration tests create uniquely-marked rows and delete them, or use
  `inRolledBackTx` from `_test_/helpers/db.ts`.

## Managers and the activity log

A `manager` signs in on the web app with their email and password. Allowed: parcels (list, add, edit, delete, print), the
Day Book report, and the member / material / city lists the parcel form needs (`MANAGER_ALLOWED` in `src/core/access.ts`).
Everything else is 403.

- **Own data only:** a manager sees, edits and deletes only the parcels they entered, and their Day Book counts only those.
  Another manager's parcel answers 404. Ownership is the manager's `create` row in `audit_log`; the `parcel` table is unchanged.
- **Log:** `migrations/006_audit_log.sql` adds `audit_log`. Each manager login, parcel create, update (before and after) and
  delete is written with who, what and when. Admin changes are not logged.
- **Admin view:** `GET /api/audit?actorId&action&entity&from&to&page&limit` (newest first) and `GET /api/audit/actors`.
  Admin only; shown in the web app as Activity Log.
