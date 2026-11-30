import type { ErrorRequestHandler, RequestHandler } from 'express';
import multer from 'multer';
import { ZodError } from 'zod';
import type { Logger } from '../config/logger.js';
import { AppError, BadRequestError, NotFoundError, PayloadTooLargeError, ValidationError } from './errors.js';
import { zodIssues } from './validate.js';

/** Final router fallback: JSON 404. */
export const notFound: RequestHandler = (req, _res, next) => {
  next(new NotFoundError(`Route ${req.method} ${req.path} not found`));
};

function normalise(err: unknown): AppError | null {
  if (err instanceof AppError) return err;
  if (err instanceof ZodError) return new ValidationError('Validation failed', zodIssues(err));
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') return new PayloadTooLargeError('File is too large');
    return new ValidationError(err.message, err.field ? [{ path: err.field, message: err.message }] : undefined);
  }
  const e = err as { type?: string; status?: number };
  if (e?.type === 'entity.parse.failed') return new BadRequestError('Malformed JSON body');
  if (e?.type === 'entity.too.large') return new PayloadTooLargeError();
  return null;
}

/** Maps any error to `{ error: { code, message, details? } }`; unknown errors become an opaque 500. */
export function errorHandler(logger: Logger): ErrorRequestHandler {
  return (err, req, res, _next) => {
    const appErr = normalise(err);
    if (!appErr) {
      logger.error({ err, method: req.method, url: req.originalUrl }, 'Unhandled error');
      res.status(500).json({ error: { code: 'INTERNAL', message: 'Internal server error' } });
      return;
    }
    if (appErr.status >= 500) logger.error({ err }, appErr.message);
    const body: { code: string; message: string; details?: unknown } = { code: appErr.code, message: appErr.message };
    if (appErr.details !== undefined) body.details = appErr.details;
    res.status(appErr.status).json({ error: body });
  };
}
