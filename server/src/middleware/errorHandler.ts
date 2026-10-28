import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { isAppError } from '../utils/errors.js';

export function errorHandler(error: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (error instanceof ZodError) {
    res.status(400).json({
      error: 'Validation failed',
      code: 'VALIDATION_ERROR',
      details: error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    });
    return;
  }

  if (isAppError(error)) {
    res.status(error.statusCode).json({
      error: error.message,
      code: error.code,
    });
    return;
  }

  const mongo = error as { code?: number; keyPattern?: Record<string, unknown> };
  if (mongo?.code === 11000) {
    const field = mongo.keyPattern ? Object.keys(mongo.keyPattern)[0] : '';
    const message =
      field === 'universityId' || field === 'rollNumber'
        ? 'This roll number is already registered to another account. Use your own roll number.'
        : field === 'cnic'
          ? 'An account with this CNIC already exists.'
          : field === 'email'
            ? 'An account with this email already exists.'
            : 'This value is already registered.';
    res.status(409).json({ error: message, code: 'DUPLICATE' });
    return;
  }

  console.error('[api]', error);
  res.status(500).json({
    error: 'Internal server error',
    code: 'INTERNAL_ERROR',
  });
}
