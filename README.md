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
npm run db:hash-admin
npm run dev                   # http://localhost:4000/api/health
```

### With Docker

```bash
docker compose up -d --build   # db (MySQL 8, host port 3307), phpMyAdmin :8082, api :4000
```

The `db` container runs `migrations/000_schema.sql` (structure only), `001_hash_admin.sql` and `002_group_members_and_parcel_widths.sql` on first start.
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
               auth.ts      JWT TokenService, AUTH_COOKIE, authCookieOptions, requireAuth (sets req.user)
               upload.ts    createUpload (multer, ext+mime allow-list, size limit, random names), resolveUploadPath
               pagination.ts createPagination (allow-listed ORDER BY), pageResult -> { rows, total, page, limit }
               convert.ts   toNumber / toDbNumber for legacy varchar money columns
               middleware.ts notFound + errorHandler
  modules/<name>/  <name>.routes.ts .controller.ts .service.ts .repository.ts .schema.ts .types.ts
  container.ts builds repositories (MySQL or injected) -> services; createContainer({ env, db?, repos? })
  app.ts       createApp(container): helmet, cors, json, cookies, pino-http, /api/health, /api/auth, requireAuth, modules, 404, errors
  server.ts    dotenv -> env -> pool -> container -> listen; graceful shutdown
_test_/        mirrors src; helpers/testApp.ts, helpers/db.ts; integration/*.int.test.ts (gated)
migrations/    000_schema.sql (dump structure), 001_hash_admin.sql, 002_group_members_and_parcel_widths.sql, scripts/hash-admin.ts
uploads/       runtime files (gitignored)
```

### API conventions

- Base path `/api`. Public: `GET /api/health`, `POST /api/auth/login`, `POST /api/auth/logout`.
  Everything else requires the `prl_token` httpOnly cookie (401 otherwise, including unknown `/api` paths).
- Success bodies are the resource itself (no envelope). Lists that page return `{ rows, total, page, limit }`.
- Errors: `{ "error": { "code", "message", "details?" } }`. Validation 422 (`details: [{ path: 'body.name', message }]`),
  auth 401, missing 404, duplicates 409, bad JSON 400, oversize upload 413, anything else opaque 500 (logged).
- Deletes use `DELETE`. Money/number varchar columns are numbers in the API (`core/convert.ts`).
- Dates are `YYYY-MM-DD` strings.

### Auth

| Method | Path | Purpose |
| --- | --- | --- |
| POST | /api/auth/login | `{ email, password }` (`username` accepted as alias) -> `{ user }` + cookie |
| POST | /api/auth/logout | clears cookie, 204 |
| GET | /api/auth/me | `{ user: { id, email, username } }` |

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
