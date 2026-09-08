import type { NextRequest } from 'next/server';
import { ERROR_CODES } from '@/constants/errors';
import { handleApiError, ok, withValidation } from '@/lib/api';
import { attachSessionCookie, verifyCsrfOrigin } from '@/lib/auth';
import { AppError } from '@/lib/errors';
import { loginSchema } from '@/lib/validators/auth';
import { authService } from '@/services/auth.service';

export const POST = withValidation(loginSchema, async (req: NextRequest, body) => {
  try {
    if (!verifyCsrfOrigin(req)) {
      throw new AppError(ERROR_CODES.CSRF_FAILED, 'Invalid request origin', 403);
    }

    const result =
      body.mode === 'claim'
        ? await authService.claimInitialPassword(req, {
            email: body.email,
            password: body.password,
            rememberMe: body.rememberMe,
          })
        : await authService.login(req, body);

    const response = ok({
      authenticated: true,
      email: result.email,
      role: 'admin' as const,
      rememberMe: result.rememberMe,
    });
    attachSessionCookie(response, result.token, { rememberMe: result.rememberMe });
    response.headers.set('Cache-Control', 'no-store');
    return response;
  } catch (err) {
    const res = handleApiError(err, { route: 'auth/login' });
    if (
      err instanceof AppError &&
      err.statusCode === 429 &&
      err.details &&
      typeof err.details === 'object' &&
      'retryAfterSeconds' in err.details
    ) {
      res.headers.set('Retry-After', String(err.details.retryAfterSeconds));
    }
    res.headers.set('Cache-Control', 'no-store');
    return res;
  }
});
