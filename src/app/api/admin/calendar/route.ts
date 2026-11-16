import { ok, withAdmin } from '@/lib/api';
import { calendarQuerySchema } from '@/lib/validators/calendar';
import { calendarService } from '@/services/calendar.service';

export const GET = withAdmin(async (req) => {
  const sp = req.nextUrl.searchParams;
  const parsed = calendarQuerySchema.parse({
    from: sp.get('from') ?? undefined,
    to: sp.get('to') ?? undefined,
    types: sp.get('types') ?? undefined,
    statuses: sp.get('statuses') ?? undefined,
    sources: sp.get('sources') ?? undefined,
    tags: sp.get('tags') ?? undefined,
    q: sp.get('q') ?? undefined,
    visibilityFilter: sp.get('visibilityFilter') ?? undefined,
    onlyAttention: sp.get('onlyAttention') ?? undefined,
  });

  const data = await calendarService.getEvents({
    ...parsed,
    visibility: 'admin',
  });

  return ok(data, { count: data.events.length });
});
