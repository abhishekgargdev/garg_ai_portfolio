import { ok, withAdmin } from '@/lib/api';
import {
  newsQueryFilterSchema,
  newsSettingsPatchSchema,
} from '@/lib/validators/news';
import { newsService } from '@/services/news.service';

export const GET = withAdmin(async (req) => {
  const raw = {
    category: req.nextUrl.searchParams.get('category') ?? undefined,
    search: req.nextUrl.searchParams.get('search') ?? undefined,
    verifiedOnly: req.nextUrl.searchParams.get('verifiedOnly') ?? undefined,
    includeDismissed: req.nextUrl.searchParams.get('includeDismissed') ?? undefined,
    limit: req.nextUrl.searchParams.get('limit') ?? undefined,
  };
  const filters = newsQueryFilterSchema.parse(raw);
  const data = await newsService.getNewsFeed(filters);
  return ok(data);
});

export const PATCH = withAdmin(async (req) => {
  const body = await req.json();
  const patch = newsSettingsPatchSchema.parse(body);
  const settings = await newsService.updateSettings(patch);
  return ok({ settings });
});
