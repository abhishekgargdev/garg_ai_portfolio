import { ZodError } from 'zod';
import { ERROR_CODES, type ErrorCode } from '@/constants/errors';
import { logger } from '@/lib/logger';

export class AppError extends Error {
  public readonly code: ErrorCode;
  public readonly statusCode: number;
  public readonly details?: Record<string, unknown>;

  constructor(
    code: ErrorCode,
    message: string,
    statusCode = 400,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }

  static validation(message: string, details?: Record<string, unknown>): AppError {
    return new AppError(ERROR_CODES.VALIDATION_ERROR, message, 400, details);
  }

  static unauthorized(message = 'Authentication required'): AppError {
    return new AppError(ERROR_CODES.UNAUTHORIZED, message, 401);
  }

  static forbidden(message = 'Forbidden'): AppError {
    return new AppError(ERROR_CODES.FORBIDDEN, message, 403);
  }

  static notFound(message = 'Resource not found'): AppError {
    return new AppError(ERROR_CODES.NOT_FOUND, message, 404);
  }

  static conflict(message: string, details?: Record<string, unknown>): AppError {
    return new AppError(ERROR_CODES.CONFLICT, message, 409, details);
  }

  static rateLimited(message = 'Too many requests'): AppError {
    return new AppError(ERROR_CODES.RATE_LIMITED, message, 429);
  }

  static internal(message = 'Internal server error'): AppError {
    return new AppError(ERROR_CODES.INTERNAL_ERROR, message, 500);
  }
}

export function normalizeError(err: unknown): AppError {
  if (err instanceof AppError) {
    return err;
  }
  if (err instanceof ZodError) {
    const firstIssue = err.issues[0];
    return new AppError(
      ERROR_CODES.VALIDATION_ERROR,
      firstIssue?.message || 'Validation failed',
      400,
      {
        issues: err.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      },
    );
  }
  if (err instanceof Error) {
    logger.error('Unhandled server error normalized to 500', {
      name: err.name,
      message: err.message,
    });
    const safeMessage =
      process.env.NODE_ENV === 'production'
        ? 'An unexpected server error occurred. Please try again.'
        : err.message || 'An unexpected server error occurred.';
    return new AppError(ERROR_CODES.INTERNAL_ERROR, safeMessage, 500);
  }
  return new AppError(ERROR_CODES.INTERNAL_ERROR, 'An unexpected server error occurred.', 500);
}
