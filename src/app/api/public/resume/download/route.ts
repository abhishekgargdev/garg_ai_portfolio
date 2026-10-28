import { NextResponse, type NextRequest } from 'next/server';
import { ERROR_CODES } from '@/constants/errors';
import { RESUME_DOWNLOAD_RATE_LIMIT } from '@/constants/hero';
import { fail, handleApiError, ok } from '@/lib/api';
import { checkRateLimit, extractClientIp } from '@/lib/rateLimit';
import { profileService } from '@/services/profile.service';

export async function GET(req: NextRequest) {
  try {
    const clientIp = extractClientIp(req);
    const rate = await checkRateLimit(
      'resume-download',
      clientIp,
      RESUME_DOWNLOAD_RATE_LIMIT.MAX_REQUESTS,
      RESUME_DOWNLOAD_RATE_LIMIT.WINDOW_SECONDS,
    );

    if (!rate.allowed) {
      const res = fail(
        ERROR_CODES.RATE_LIMITED,
        'Too many resume download requests. Please retry shortly.',
        429,
      );
      res.headers.set('Retry-After', String(rate.resetInSeconds));
      return res;
    }

    const { downloadUrl, tracked } = await profileService.prepareResumeDownload({
      userAgent: req.headers.get('user-agent'),
      referrer: req.headers.get('referer'),
      source: req.nextUrl.searchParams.get('source')?.slice(0, 40) || 'hero',
    });

    if (req.nextUrl.searchParams.get('mode') === 'json') {
      return ok({ url: downloadUrl, tracked }, null, 200);
    }

    const redirectTarget = downloadUrl.startsWith('/')
      ? new URL(downloadUrl, req.nextUrl.origin)
      : downloadUrl;

    const response = NextResponse.redirect(redirectTarget, { status: 302 });
    response.headers.set('Cache-Control', 'no-store');
    return response;
  } catch (err) {
    return handleApiError(err, { path: '/api/public/resume/download', method: 'GET' });
  }
}
