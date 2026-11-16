import { NextRequest } from 'next/server';
import { handleApiError, ok } from '@/lib/api';
import { calendarQuerySchema } from '@/lib/validators/calendar';
import { calendarService } from '@/services/calendar.service';

export const dynamic = 'force-dynamic';

/**
 * Public-only activity calendar endpoint.
 * Server enforces visibility='public' and strips all internal/draft/private items.
 */
export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const parsed = calendarQuerySchema.parse({
      from: sp.get('from') ?? undefined,
      to: sp.get('to') ?? undefined,
      types: sp.get('types') ?? undefined,
      tags: sp.get('tags') ?? undefined,
      q: sp.get('q') ?? undefined,
    });

    const data = await calendarService.getEvents({
      from: parsed.from,
      to: parsed.to,
      types: parsed.types,
      tags: parsed.tags,
      q: parsed.q,
      visibility: 'public',
    });

    const res = ok(data, { count: data.events.length });
    res.headers.set('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
    return res;
  } catch (error) {
    return handleApiError(error);
  }
}
