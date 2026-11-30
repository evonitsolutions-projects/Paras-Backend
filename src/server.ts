import dotenv from 'dotenv';
import { createApp } from './app.js';
import { loadEnv } from './config/env.js';
import { createLogger } from './config/logger.js';
import { createContainer } from './container.js';
import { createMySqlDb } from './core/db.js';

dotenv.config({ quiet: true });

const env = loadEnv();
const logger = createLogger(env);
const db = createMySqlDb(env);
const app = createApp(createContainer({ env, logger, db }));

const server = app.listen(env.PORT, () => {
  logger.info({ port: env.PORT, env: env.NODE_ENV }, `API listening on http://localhost:${env.PORT}/api`);
});

let closing = false;
function shutdown(signal: string): void {
  if (closing) return;
  closing = true;
  logger.info({ signal }, 'Shutting down');
  server.close(() => {
    db.close()
      .catch((err: unknown) => logger.error({ err }, 'Error closing DB pool'))
      .finally(() => process.exit(0));
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
