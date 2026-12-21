import { NextResponse, type NextRequest } from 'next/server';
import { ERROR_CODES } from '@/constants/errors';
import { RESUME_DOWNLOAD_RATE_LIMIT } from '@/constants/hero';
import { RESUME_EXPORT_FORMATS, type ResumeExportFormat } from '@/constants/resume';
import { API_ROUTES } from '@/constants/routes';
import { fail, handleApiError, ok } from '@/lib/api';
import { checkRateLimit, extractClientIp } from '@/lib/rateLimit';
import { resumeService } from '@/services/resume.service';

export const runtime = 'nodejs';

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

    const rawFormat = req.nextUrl.searchParams.get('format')?.toLowerCase() ?? 'pdf';
    const source = req.nextUrl.searchParams.get('source')?.slice(0, 40) || 'hero';

    if (rawFormat === 'data') {
      const data = await resumeService.getPublicResumeDocumentData();
      const res = ok(data, null, 200);
      res.headers.set('Cache-Control', 'no-store');
      return res;
    }

    const format: ResumeExportFormat = (RESUME_EXPORT_FORMATS as readonly string[]).includes(
      rawFormat,
    )
      ? (rawFormat as ResumeExportFormat)
      : 'pdf';

    const generated = await resumeService.generatePublicResumeDownload({
      format,
      userAgent: req.headers.get('user-agent'),
      referrer: req.headers.get('referer'),
      source,
    });

    if (req.nextUrl.searchParams.get('mode') === 'json') {
      return ok(
        {
          url: `${API_ROUTES.PUBLIC_RESUME_DOWNLOAD}?format=${format}&source=${encodeURIComponent(source)}`,
          filename: generated.filename,
          tracked: generated.tracked,
        },
        null,
        200,
      );
    }

    return new NextResponse(new Uint8Array(generated.buffer), {
      status: 200,
      headers: {
        'Content-Type': generated.mimeType,
        'Content-Disposition': `attachment; filename="${generated.filename}"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    return handleApiError(err, { path: '/api/public/resume/download', method: 'GET' });
  }
}
