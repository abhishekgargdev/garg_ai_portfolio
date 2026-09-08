import type { NextRequest } from 'next/server';
import { handleApiError, ok } from '@/lib/api';
import { authService } from '@/services/auth.service';

export async function GET(req: NextRequest) {
  try {
    const info = await authService.getSessionInfo(req);
    const response = ok(info);
    response.headers.set('Cache-Control', 'no-store');
    return response;
  } catch (err) {
    return handleApiError(err, { route: 'auth/me' });
  }
}
