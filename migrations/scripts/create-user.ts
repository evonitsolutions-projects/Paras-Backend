/**
 * Create a login user in the `admin` table with a role (run after migrations 001 and 003).
 *
 *   npm run db:create-user -- --email assigner@example.test --role trip_assigner
 *   NEW_USER_PASSWORD='...' npm run db:create-user -- --email boss@example.test --role admin
 *
 * The password comes from the NEW_USER_PASSWORD env var or, when unset, a hidden prompt; never from argv
 * (it would end up in shell history and `ps`). It is bcrypt-hashed with BCRYPT_ROUNDS. An existing email
 * (case-insensitive, like the column collation) is refused; nothing is updated.
 * Reads DB settings from backend/.env. Never prints the password.
 */
import { pathToFileURL } from 'node:url';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import { z } from 'zod';
import { loadEnv } from '../../src/config/env.js';
import { createMySqlDb, type Db } from '../../src/core/db.js';
import { ROLES, roleSchema, type Role } from '../../src/core/roles.js';

export interface CreateUserArgs {
  email: string;
  role: Role;
}

const emailSchema = z.email().max(150);

/** Parses `--email <e> --role <r>` (or `--email=<e>`). Throws a readable Error on anything else. */
export function parseCreateUserArgs(argv: readonly string[]): CreateUserArgs {
  const values: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    const m = /^--([a-z-]+)(?:=(.*))?$/.exec(arg);
    const name = m?.[1];
    if (name === 'password') throw new Error('Do not pass the password on the command line: set NEW_USER_PASSWORD or answer the prompt');
    if (!m || (name !== 'email' && name !== 'role')) throw new Error(`Unknown argument: ${arg} (usage: --email <email> --role <${ROLES.join('|')}>)`);
    const value = m[2] ?? argv[++i];
    if (value === undefined) throw new Error(`--${name} needs a value`);
    values[name] = value.trim();
  }
  if (!values.email) throw new Error('--email is required');
  if (!emailSchema.safeParse(values.email).success) throw new Error(`Not a valid email: ${values.email}`);
  if (!values.role) throw new Error(`--role is required (${ROLES.join('|')})`);
  const role = roleSchema.safeParse(values.role);
  if (!role.success) throw new Error(`--role must be one of ${ROLES.join('|')}`);
  return { email: values.email, role: role.data };
}

/** 8..72 characters (bcrypt ignores bytes after 72). */
export function checkNewPassword(password: string): void {
  if (password.length < 8) throw new Error('Password must be at least 8 characters');
  if (Buffer.byteLength(password, 'utf8') > 72) throw new Error('Password must be at most 72 bytes (bcrypt limit)');
}

/** Inserts the user and returns its id. Throws if the email exists or the schema is missing migrations 001/003. */
export async function createUser(db: Db, opts: CreateUserArgs & { password: string; rounds: number }): Promise<number> {
  checkNewPassword(opts.password);
  const cols = await db.query<{ name: string; len: number | null }>(
    `SELECT COLUMN_NAME AS name, CHARACTER_MAXIMUM_LENGTH AS len FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'admin' AND COLUMN_NAME IN ('password', 'role')`,
  );
  const password = cols.find((c) => c.name === 'password');
  if (!password || Number(password.len) < 60) throw new Error('admin.password is too short for bcrypt: apply migrations/001_hash_admin.sql first');
  if (!cols.some((c) => c.name === 'role')) throw new Error('admin.role is missing: apply migrations/003_admin_role.sql first');

  const existing = await db.query<{ id: number }>('SELECT id FROM admin WHERE LOWER(email) = LOWER(?) LIMIT 1', [opts.email]);
  if (existing.length > 0) throw new Error(`A user with email ${opts.email} already exists (id ${existing[0]!.id}); nothing changed`);

  const hash = await bcrypt.hash(opts.password, opts.rounds);
  const res = await db.exec('INSERT INTO admin (email, password, role) VALUES (?, ?, ?)', [opts.email, hash, opts.role]);
  return res.insertId;
}

/** Reads one line from the terminal without echoing it. */
function promptHidden(question: string): Promise<string> {
  const { stdin, stdout } = process;
  if (!stdin.isTTY) return Promise.reject(new Error('No terminal for the password prompt: set NEW_USER_PASSWORD'));
  return new Promise((resolve, reject) => {
    let value = '';
    stdout.write(question);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    const done = (err?: Error) => {
      stdin.setRawMode(false);
      stdin.pause();
      stdin.off('data', onData);
      stdout.write('\n');
      if (err) reject(err);
      else resolve(value);
    };
    const onData = (chunk: string) => {
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n') return done();
        if (ch === '\u0003') return done(new Error('Cancelled'));
        if (ch === '\u007f' || ch === '\b') value = value.slice(0, -1);
        else value += ch;
      }
    };
    stdin.on('data', onData);
  });
}

async function readPassword(): Promise<string> {
  const fromEnv = process.env.NEW_USER_PASSWORD;
  if (fromEnv) return fromEnv;
  const first = await promptHidden('Password for the new user: ');
  checkNewPassword(first);
  const again = await promptHidden('Repeat the password: ');
  if (again !== first) throw new Error('Passwords do not match');
  return first;
}

async function main(): Promise<void> {
  const args = parseCreateUserArgs(process.argv.slice(2));
  const password = await readPassword();
  checkNewPassword(password);
  dotenv.config({ quiet: true });
  const env = loadEnv();
  const db = createMySqlDb(env);
  try {
    const id = await createUser(db, { ...args, password, rounds: env.BCRYPT_ROUNDS });
    process.stdout.write(`created user ${args.email} (id ${id}, role ${args.role}) in ${env.DB_NAME}\n`);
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
