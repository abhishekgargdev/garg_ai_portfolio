import type { NextRequest } from 'next/server';
import { ERROR_CODES } from '@/constants/errors';
import { fail, ok, withValidation } from '@/lib/api';
import { checkRateLimit, extractClientIp, hashIdentifier } from '@/lib/rateLimit';
import { trackPageViewSchema } from '@/lib/validators/tracking';
import { trackingService } from '@/services/tracking.service';

const TRACK_RATE_LIMIT = 60;
const TRACK_WINDOW_SECONDS = 60;

export const POST = withValidation(trackPageViewSchema, async (req: NextRequest, body) => {
  const clientIp = extractClientIp(req);
  const rate = await checkRateLimit('track', clientIp, TRACK_RATE_LIMIT, TRACK_WINDOW_SECONDS);

  if (!rate.allowed) {
    const res = fail(
      ERROR_CODES.RATE_LIMITED,
      'Too many page-view events from this client. Please retry shortly.',
      429,
    );
    res.headers.set('Retry-After', String(rate.resetInSeconds));
    return res;
  }

  const userAgent = req.headers.get('user-agent');
  const country =
    req.headers.get('x-vercel-ip-country') ||
    req.headers.get('cf-ipcountry') ||
    'Unknown';
  const ipHash = hashIdentifier(clientIp);
  const result = await trackingService.recordPageView(body, userAgent, {
    ipHash,
    country,
  });
  return ok(result, null, result.recorded ? 201 : 202);
});
