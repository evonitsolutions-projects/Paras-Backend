import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { z } from 'zod';
import { ValidationError } from './errors.js';

/** Wraps an async handler so rejections reach the error middleware (Express 4 does not do this). */
export function asyncHandler<Req extends Request = Request>(
  fn: (req: Req, res: Response, next: NextFunction) => Promise<unknown>,
): RequestHandler {
  return (req, res, next) => {
    fn(req as Req, res, next).catch(next);
  };
}

/** 200 with the payload as-is (no envelope; errors use `{ error }`). */
export function ok<T>(res: Response, data: T): void {
  res.status(200).json(data);
}

export function created<T>(res: Response, data: T): void {
  res.status(201).json(data);
}

export function noContent(res: Response): void {
  res.status(204).end();
}

export const idSchema = z.coerce.number().int().positive();

/** `{ id }` route params schema, for `validate({ params: idParams })`. */
export const idParams = z.object({ id: idSchema });

/** Parses a positive integer id (route param or query value); throws 422 otherwise. */
export function parseId(value: unknown, name = 'id'): number {
  const s = typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '';
  if (!/^\d+$/.test(s)) throw new ValidationError(`Invalid ${name}`, [{ path: name, message: 'Must be a positive integer' }]);
  const n = Number(s);
  if (!Number.isSafeInteger(n) || n <= 0) throw new ValidationError(`Invalid ${name}`, [{ path: name, message: 'Must be a positive integer' }]);
  return n;
}
