/**
 * One-time migration: bcrypt every plaintext `admin.password` (run after 001_hash_admin.sql).
 *
 *   npm run db:hash-admin                       # hash all plaintext rows (idempotent)
 *   ADMIN_EMAIL=a@b.c ADMIN_PASSWORD=secret npm run db:hash-admin
 *                                               # also create/reset that admin (fresh dev DB)
 *
 * Reads DB settings from backend/.env. Never prints passwords.
 */
import { pathToFileURL } from 'node:url';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import { loadEnv } from '../../src/config/env.js';
import { createMySqlDb, type Db } from '../../src/core/db.js';
import { isBcryptHash } from '../../src/modules/auth/auth.service.js';

export interface HashAdminResult {
  hashed: number;
  alreadyHashed: number;
  upserted: 'created' | 'updated' | null;
}

export async function hashAdminPasswords(
  db: Db,
  opts: { rounds: number; adminEmail?: string; adminPassword?: string },
): Promise<HashAdminResult> {
  const [col] = await db.query<{ len: number }>(
    `SELECT CHARACTER_MAXIMUM_LENGTH AS len FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'admin' AND COLUMN_NAME = 'password'`,
  );
  if (!col || Number(col.len) < 60) {
    throw new Error('admin.password is too short for bcrypt: apply migrations/001_hash_admin.sql first');
  }

  const result: HashAdminResult = { hashed: 0, alreadyHashed: 0, upserted: null };
  const rows = await db.query<{ id: number; password: string }>('SELECT id, password FROM admin');
  for (const row of rows) {
    if (isBcryptHash(row.password)) {
      result.alreadyHashed++;
      continue;
    }
    await db.exec('UPDATE admin SET password = ? WHERE id = ?', [await bcrypt.hash(row.password, opts.rounds), row.id]);
    result.hashed++;
  }

  if (opts.adminEmail && opts.adminPassword) {
    const hash = await bcrypt.hash(opts.adminPassword, opts.rounds);
    const res = await db.exec('UPDATE admin SET password = ? WHERE email = ?', [hash, opts.adminEmail]);
    if (res.affectedRows > 0) {
      result.upserted = 'updated';
    } else {
      await db.exec('INSERT INTO admin (email, password) VALUES (?, ?)', [opts.adminEmail, hash]);
      result.upserted = 'created';
    }
  }
  return result;
}

async function main(): Promise<void> {
  dotenv.config({ quiet: true });
  const env = loadEnv();
  const db = createMySqlDb(env);
  try {
    const r = await hashAdminPasswords(db, {
      rounds: env.BCRYPT_ROUNDS,
      adminEmail: process.env.ADMIN_EMAIL,
      adminPassword: process.env.ADMIN_PASSWORD,
    });
    process.stdout.write(
      `admin passwords: ${r.hashed} hashed, ${r.alreadyHashed} already bcrypt` +
        (r.upserted ? `; admin ${process.env.ADMIN_EMAIL} ${r.upserted}` : '') +
        '\n',
    );
  } finally {
    await db.close();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((err: unknown) => {
    process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(1);
  });
}
