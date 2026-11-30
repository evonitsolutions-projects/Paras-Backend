import { z } from 'zod';

const bool = z
  .enum(['true', 'false', '1', '0', ''])
  .default('false')
  .transform((v) => v === 'true' || v === '1');

const optionalString = z.string().default('');

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),

  DB_HOST: z.string().min(1).default('127.0.0.1'),
  DB_PORT: z.coerce.number().int().positive().default(3306),
  DB_USER: z.string().min(1).default('root'),
  DB_PASSWORD: optionalString,
  DB_NAME: z.string().min(1, 'DB_NAME is required'),
  DB_CONNECTION_LIMIT: z.coerce.number().int().positive().default(10),

  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_EXPIRES_IN: z
    .string()
    .regex(/^\d+[smhd]?$/, 'JWT_EXPIRES_IN must look like 30m, 8h or 7d')
    .default('8h'),
  COOKIE_SECURE: bool,
  BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(10),

  CORS_ORIGIN: z
    .string()
    .default('http://localhost:5173')
    .transform((v) => v.split(',').map((s) => s.trim()).filter(Boolean)),

  UPLOAD_DIR: z.string().min(1).default('./uploads'),
  /** Optional: the legacy PHP app's uploads directory, used to serve documents stored as ./uploads/... paths. */
  LEGACY_UPLOAD_ROOT: optionalString,
  MAX_UPLOAD_MB: z.coerce.number().positive().default(5),

  SMS_ENABLED: bool,
  SMS_GATEWAY_URL: optionalString,
  SMS_AUTH_KEY: optionalString,
  SMS_SENDER_ID: optionalString,
});

export type Env = z.infer<typeof envSchema>;

/**
 * Validates environment variables. Does NOT read `.env` itself (server.ts / scripts call dotenv first),
 * so tests stay hermetic: pass a plain object.
 */
export function loadEnv(source: Record<string, string | undefined> = process.env): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const lines = result.error.issues.map((i) => `  ${i.path.join('.') || '(root)'}: ${i.message}`);
    throw new Error(`Invalid environment configuration:\n${lines.join('\n')}`);
  }
  return result.data;
}
