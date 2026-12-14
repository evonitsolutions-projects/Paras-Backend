/**
 * Create a login in `emp_password` (run after migrations 001, 003 and 004).
 *
 *   npm run db:create-user -- --username boss@example.test --role admin
 *   npm run db:create-user -- --username ravi --role driver --emp-id 7
 *
 * trip_assigner and driver logins belong to an employee (--emp-id); admins do not. Employee logins can also be
 * managed on the web app's employee form. The password comes from the NEW_USER_PASSWORD env var or, when unset,
 * a hidden prompt; never from argv (it would end up in shell history and `ps`). Reads DB settings from
 * backend/.env. Never prints the password.
 */
import { pathToFileURL } from 'node:url';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import { loadEnv } from '../../src/config/env.js';
import { createMySqlDb, type Db } from '../../src/core/db.js';
import { USERNAME_RE } from '../../src/modules/employees/employees.schema.js';
import { ROLES, roleSchema, type Role } from '../../src/core/roles.js';

export interface CreateUserArgs {
  username: string;
  role: Role;
  empId?: number;
}

/** Parses `--username <u> --role <r> [--emp-id <n>]` (`--email` = `--username`). Throws a readable Error otherwise. */
export function parseCreateUserArgs(argv: readonly string[]): CreateUserArgs {
  const usage = `usage: --username <name> --role <${ROLES.join('|')}> [--emp-id <id>]`;
  const values: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    const m = /^--([a-z-]+)(?:=(.*))?$/.exec(arg);
    const name = m?.[1] === 'email' ? 'username' : m?.[1];
    if (name === 'password') throw new Error('Do not pass the password on the command line: set NEW_USER_PASSWORD or answer the prompt');
    if (!m || (name !== 'username' && name !== 'role' && name !== 'emp-id')) throw new Error(`Unknown argument: ${arg} (${usage})`);
    const value = m[2] ?? argv[++i];
    if (value === undefined) throw new Error(`--${name} needs a value`);
    values[name] = value.trim();
  }
  const username = values.username;
  if (!username) throw new Error('--username is required');
  if (!USERNAME_RE.test(username)) throw new Error(`Not a valid username: ${username} (3 or more letters, digits or . _ @ + -)`);
  if (!values.role) throw new Error(`--role is required (${ROLES.join('|')})`);
  const role = roleSchema.safeParse(values.role);
  if (!role.success) throw new Error(`--role must be one of ${ROLES.join('|')}`);
  if (role.data === 'admin') {
    if (values['emp-id'] !== undefined) throw new Error('An admin is not an employee: leave out --emp-id');
    return { username, role: role.data };
  }
  const empId = Number(values['emp-id']);
  if (!Number.isInteger(empId) || empId <= 0) throw new Error(`--emp-id (the employee's id) is required for ${role.data}`);
  return { username, role: role.data, empId };
}

/** 8..72 characters (bcrypt ignores bytes after 72). */
export function checkNewPassword(password: string): void {
  if (password.length < 8) throw new Error('Password must be at least 8 characters');
  if (Buffer.byteLength(password, 'utf8') > 72) throw new Error('Password must be at most 72 bytes (bcrypt limit)');
}

/** Inserts the login and returns its id. Throws if it exists, the employee does not, or a migration is missing. */
export async function createUser(db: Db, opts: CreateUserArgs & { password: string; rounds: number }): Promise<number> {
  checkNewPassword(opts.password);
  const cols = await db.query<{ name: string }>(
    `SELECT COLUMN_NAME AS name FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'emp_password' AND COLUMN_NAME = 'emp_id'`,
  );
  if (cols.length === 0) throw new Error('emp_password is missing: apply migrations/004_emp_password.sql first');

  const existing = await db.query<{ id: number }>('SELECT id FROM emp_password WHERE username = ? LIMIT 1', [opts.username]);
  if (existing.length > 0) throw new Error(`A user named ${opts.username} already exists (id ${existing[0]!.id}); nothing changed`);
  if (opts.empId !== undefined) {
    const emp = await db.query('SELECT 1 AS x FROM employee WHERE emp_id = ? LIMIT 1', [opts.empId]);
    if (emp.length === 0) throw new Error(`No employee with id ${opts.empId}`);
    const taken = await db.query('SELECT 1 AS x FROM emp_password WHERE emp_id = ? LIMIT 1', [opts.empId]);
    if (taken.length > 0) throw new Error(`Employee ${opts.empId} already has a login; nothing changed`);
  }

  const hash = await bcrypt.hash(opts.password, opts.rounds);
  const res = await db.exec('INSERT INTO emp_password (emp_id, username, password, role) VALUES (?, ?, ?, ?)', [
    opts.empId ?? null, opts.username, hash, opts.role,
  ]);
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
    process.stdout.write(`created user ${args.username} (id ${id}, role ${args.role}) in ${env.DB_NAME}\n`);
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
