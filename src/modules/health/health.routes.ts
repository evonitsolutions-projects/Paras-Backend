import { Router } from 'express';
import type { Container } from '../../container.js';
import { asyncHandler } from '../../core/http.js';

/** GET /api/health (public): liveness + DB ping. 503 when the DB is configured but unreachable. */
export function healthRoutes(c: Container): Router {
  const r = Router();
  r.get(
    '/',
    asyncHandler(async (_req, res) => {
      let db: 'up' | 'down' | 'unconfigured' = 'unconfigured';
      if (c.db) {
        try {
          await c.db.query('SELECT 1 AS ok');
          db = 'up';
        } catch (err) {
          c.logger.warn({ err }, 'Health check: database unreachable');
          db = 'down';
        }
      }
      res.status(db === 'down' ? 503 : 200).json({
        status: db === 'down' ? 'degraded' : 'ok',
        db,
        uptime: Math.round(process.uptime()),
      });
    }),
  );
  return r;
}
