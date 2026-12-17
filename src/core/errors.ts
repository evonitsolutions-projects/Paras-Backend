/** Field-level problem reported with 422 responses. `path` is dotted, e.g. `body.name`. */
export interface FieldIssue {
  path: string;
  message: string;
}

/** Base class for every error that maps to a JSON `{ error: { code, message, details? } }` response. */
export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class BadRequestError extends AppError {
  constructor(message = 'Bad request', details?: unknown) {
    super(400, 'BAD_REQUEST', message, details);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Authentication required', code = 'UNAUTHORIZED') {
    super(401, code, message);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'Forbidden', code = 'FORBIDDEN') {
    super(403, code, message);
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Not found') {
    super(404, 'NOT_FOUND', message);
  }
}

export class ConflictError extends AppError {
  constructor(message = 'Conflict', details?: unknown) {
    super(409, 'CONFLICT', message, details);
  }
}

export class PayloadTooLargeError extends AppError {
  constructor(message = 'Payload too large') {
    super(413, 'PAYLOAD_TOO_LARGE', message);
  }
}

export class TooManyRequestsError extends AppError {
  constructor(message = 'Too many attempts. Please try again later.') {
    super(429, 'TOO_MANY_REQUESTS', message);
  }
}

export class ValidationError extends AppError {
  constructor(message = 'Validation failed', details?: FieldIssue[]) {
    super(422, 'VALIDATION_ERROR', message, details);
  }
}
