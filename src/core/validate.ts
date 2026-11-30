import type { RequestHandler } from 'express';
import type { ZodError, ZodType } from 'zod';
import { ValidationError, type FieldIssue } from './errors.js';

export interface RequestSchemas {
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
}

export function zodIssues(err: ZodError, prefix?: string): FieldIssue[] {
  return err.issues.map((i) => ({
    path: [prefix, ...i.path.map(String)].filter(Boolean).join('.'),
    message: i.message,
  }));
}

/**
 * Validates and REPLACES req.body / req.query / req.params with the parsed (coerced, stripped) values.
 * All failing parts are reported together as one 422 with `details: [{ path: 'body.name', message }]`.
 * In the handler, cast to the schema type: `const input = req.body as z.infer<typeof createSchema>`.
 */
export function validate(schemas: RequestSchemas): RequestHandler {
  return (req, _res, next) => {
    const issues: FieldIssue[] = [];
    for (const part of ['params', 'query', 'body'] as const) {
      const schema = schemas[part];
      if (!schema) continue;
      const result = schema.safeParse(req[part] ?? {});
      if (result.success) {
        // Express 4: req.query is a plain writable property.
        (req as unknown as Record<string, unknown>)[part] = result.data;
      } else {
        issues.push(...zodIssues(result.error, part));
      }
    }
    if (issues.length) return next(new ValidationError('Validation failed', issues));
    next();
  };
}
