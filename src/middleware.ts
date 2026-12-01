import { NextResponse, type NextRequest } from 'next/server';
import { AUTH_COOKIE_NAME, ADMIN_ROUTES, PUBLIC_ROUTES } from '@/constants/routes';
import { ERROR_CODES } from '@/constants/errors';
import {
  attachSessionCookie,
  signAdminToken,
  verifyAdminToken,
  verifyCsrfOrigin,
} from '@/lib/auth-edge';

const PUBLIC_ADMIN_PATHS = new Set<string>([
  ADMIN_ROUTES.LOGIN,
  PUBLIC_ROUTES.LOGIN,
  '/admin/manifest.webmanifest',
  '/api/admin/auth/login',
  '/api/admin/auth/logout',
  '/api/admin/auth/session',
  '/api/admin/calendar/ics',
  '/api/admin/linkedin/callback',
  '/api/admin/connections/oauth/google/callback',
]);

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const isLoginAlias = pathname === '/login';
  const isPreviewPage = pathname.startsWith('/preview');
  const isAdminLoginPage = pathname === ADMIN_ROUTES.LOGIN;
  const isAdminPage = pathname.startsWith('/admin');
  const isAdminApi = pathname.startsWith('/api/admin');

  if (isPreviewPage) {
    const res = NextResponse.next();
    res.headers.set('X-Robots-Tag', 'noindex, nofollow');
    return res;
  }

  if (!isAdminPage && !isAdminApi && !isLoginAlias) {
    return NextResponse.next();
  }

  const token = req.cookies.get(AUTH_COOKIE_NAME)?.value;
  const session = token ? await verifyAdminToken(token) : null;

  // Redirect already-authenticated admins away from /login or /admin/login to /admin
  if (isLoginAlias || isAdminLoginPage) {
    if (session) {
      const dashboardUrl = new URL(ADMIN_ROUTES.DASHBOARD, req.url);
      const redirectRes = NextResponse.redirect(dashboardUrl);
      redirectRes.headers.set('X-Robots-Tag', 'noindex, nofollow');
      return redirectRes;
    }

    if (isLoginAlias) {
      const targetUrl = new URL(ADMIN_ROUTES.LOGIN, req.url);
      const redirectRes = NextResponse.redirect(targetUrl);
      redirectRes.headers.set('X-Robots-Tag', 'noindex, nofollow');
      return redirectRes;
    }

    const res = NextResponse.next();
    res.headers.set('X-Robots-Tag', 'noindex, nofollow');
    return res;
  }

  if (PUBLIC_ADMIN_PATHS.has(pathname)) {
    const res = NextResponse.next();
    if (isAdminPage) {
      res.headers.set('X-Robots-Tag', 'noindex, nofollow');
    }
    return res;
  }

  // CSRF check for state-changing admin API routes
  if (isAdminApi && !verifyCsrfOrigin(req)) {
    return NextResponse.json(
      {
        success: false,
        data: null,
        error: {
          code: ERROR_CODES.CSRF_FAILED,
          message: 'Cross-site request blocked by origin verification.',
        },
        meta: null,
      },
      { status: 403 },
    );
  }

  if (!session) {
    if (isAdminApi) {
      return NextResponse.json(
        {
          success: false,
          data: null,
          error: {
            code: ERROR_CODES.UNAUTHORIZED,
            message: 'Admin authentication required.',
          },
          meta: null,
        },
        { status: 401 },
      );
    }

    const loginUrl = new URL(ADMIN_ROUTES.LOGIN, req.url);
    loginUrl.searchParams.set('next', pathname);
    const redirectRes = NextResponse.redirect(loginUrl);
    redirectRes.headers.set('X-Robots-Tag', 'noindex, nofollow');
    return redirectRes;
  }

  const response = NextResponse.next();
  if (isAdminPage) {
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  }

  // Sliding expiry: refresh token if more than 12 hours have elapsed since issuance
  const nowSec = Math.floor(Date.now() / 1000);
  if (session.iat && nowSec - session.iat > 60 * 60 * 12) {
    const refreshed = await signAdminToken({
      sub: session.sub,
      email: session.email,
      role: 'admin',
      rememberMe: session.rememberMe,
      sv: session.sv,
      sid: session.sid,
    });
    attachSessionCookie(response, refreshed, { rememberMe: session.rememberMe });
  }

  return response;
}

export const config = {
  matcher: ['/admin/:path*', '/api/admin/:path*', '/login', '/preview/:path*'],
};
