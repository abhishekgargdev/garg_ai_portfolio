import { ok, withAdmin } from '@/lib/api';
import { newsRefreshRequestSchema } from '@/lib/validators/news';
import { newsService } from '@/services/news.service';

export const POST = withAdmin(async (req) => {
  const body = await req.json().catch(() => ({}));
  const input = newsRefreshRequestSchema.parse(body);
  const summary = await newsService.refreshNews(input);
  return ok(summary);
});
