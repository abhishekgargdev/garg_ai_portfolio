import type { NextRequest } from 'next/server';
import { ERROR_CODES } from '@/constants/errors';
import { fail, handleApiError, ok } from '@/lib/api';
import { clearSessionCookie, verifyCsrfOrigin } from '@/lib/auth';
import { authService } from '@/services/auth.service';

export async function POST(req: NextRequest) {
  try {
    if (!verifyCsrfOrigin(req)) {
      return fail(ERROR_CODES.CSRF_FAILED, 'Invalid request origin', 403);
    }

    await authService.recordLogout(req);
    const response = ok({ authenticated: false });
    clearSessionCookie(response);
    response.headers.set('Cache-Control', 'no-store');
    return response;
  } catch (err) {
    return handleApiError(err, { route: 'auth/logout' });
  }
}
