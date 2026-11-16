import { NextRequest, NextResponse } from 'next/server';
import { handleApiError } from '@/lib/api';
import { calendarService } from '@/services/calendar.service';

export const dynamic = 'force-dynamic';

/**
 * Private iCal (.ics) subscription endpoint authenticated by a rotatable SHA-256 hashed token.
 * Does NOT require a browser session cookie so Google Calendar / Apple Calendar can poll it directly.
 */
export async function GET(req: NextRequest) {
  try {
    const token = req.nextUrl.searchParams.get('token')?.trim() ?? '';
    const ics = await calendarService.getIcsFeedByToken(token);

    return new NextResponse(ics, {
      status: 200,
      headers: {
        'Content-Type': 'text/calendar; charset=utf-8',
        'Content-Disposition': 'inline; filename="abhishek-garg-calendar.ics"',
        'Cache-Control': 'private, no-store, max-age=0',
        'X-Robots-Tag': 'noindex, nofollow',
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
