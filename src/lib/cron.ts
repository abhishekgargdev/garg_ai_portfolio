import crypto from 'node:crypto';
import type { NextRequest } from 'next/server';
import { getEnv } from '@/config/env';
import { ERROR_CODES } from '@/constants/errors';
import { AppError } from '@/lib/errors';

/**
 * Verifies the Bearer CRON_SECRET authorization header using constant-time comparison.
 */
export function assertCronAuthorized(req: NextRequest): void {
  const { CRON_SECRET } = getEnv();
  if (!CRON_SECRET) {
    throw new AppError(
      ERROR_CODES.CONFIG_MISSING,
      'CRON_SECRET is not configured on the server.',
      503,
    );
  }

  const authHeader = req.headers.get('authorization') ?? '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const provided = match?.[1]?.trim() ?? '';

  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(CRON_SECRET, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw new AppError(ERROR_CODES.UNAUTHORIZED, 'Invalid cron authorization token.', 401);
  }
}
