import bcrypt from 'bcryptjs';
import type { Express } from 'express';
import request from 'supertest';
import { expect } from 'vitest';
import { loadEnv, type Env } from '../../src/config/env.js';
import { createApp } from '../../src/app.js';
import { createContainer, type Container, type Repos } from '../../src/container.js';
import { AUTH_COOKIE } from '../../src/core/auth.js';
import type { Role } from '../../src/core/roles.js';
import { createMemoryAdminRepository } from '../modules/auth/auth.memory.js';
import { createMemoryAuditRepository } from '../modules/audit/audit.memory.js';

export const TEST_ADMIN = { id: 1, email: 'admin@example.test', password: 'test-password', role: 'admin' } as const;
/** A `trip_assigner` user (mobile app). Seeded next to TEST_ADMIN in the default admin repository. */
export const TEST_ASSIGNER = { id: 2, email: 'assigner@example.test', password: 'assigner-password', role: 'trip_assigner' } as const;

/** Deterministic env for tests (no .env file is read). */
export function testEnv(overrides: Record<string, string> = {}): Env {
  return loadEnv({
    NODE_ENV: 'test',
    DB_NAME: 'parasroadslines_test',
    JWT_SECRET: 't'.repeat(48),
    JWT_EXPIRES_IN: '1h',
    COOKIE_SECURE: 'false',
    BCRYPT_ROUNDS: '4',
    UPLOAD_DIR: './uploads-test',
    ...overrides,
  });
}

export interface TestAppOptions {
  /** In-memory repositories for the modules under test. Unspecified repos throw if touched. */
  repos?: Partial<Repos>;
  env?: Record<string, string>;
}

export interface TestApp {
  app: Express;
  container: Container;
  env: Env;
  /** supertest agent already logged in (cookie jar kept between requests); TEST_ADMIN unless other creds are given. */
  agent: (creds?: { email: string; password: string }) => Promise<ReturnType<typeof request.agent>>;
}

/**
 * Builds the real Express app on top of in-memory repositories.
 *   const { app, agent } = buildTestApp({ repos: { members: createMemoryMembersRepository(seed) } });
 *   const api = await agent();
 *   await api.get('/api/members').expect(200);
 *   await request(app).get('/api/members').expect(401);
 */
export function buildTestApp(opts: TestAppOptions = {}): TestApp {
  const env = testEnv(opts.env);
  const admin =
    opts.repos?.admin ??
    createMemoryAdminRepository(
      [TEST_ADMIN, TEST_ASSIGNER].map((u) => ({ id: u.id, username: u.email, password: bcrypt.hashSync(u.password, 4), role: u.role })),
    );
  const container = createContainer({ env, repos: { audit: createMemoryAuditRepository(), ...opts.repos, admin } });
  const app = createApp(container);
  return { app, container, env, agent: (creds) => loginAgent(app, creds) };
}

export async function loginAgent(app: Express, creds: { email: string; password: string } = TEST_ADMIN) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/login').send({ email: creds.email, password: creds.password });
  expect(res.status, `login failed: ${JSON.stringify(res.body)}`).toBe(200);
  return agent;
}

/** Raw `Cookie` header value for one-off requests: request(app).get(url).set('Cookie', authCookie(container)). */
export function authCookie(container: Container, user: { id: number; email: string; role: Role } = TEST_ADMIN): string {
  return `${AUTH_COOKIE}=${container.tokens.sign({ id: user.id, email: user.email, role: user.role })}`;
}
