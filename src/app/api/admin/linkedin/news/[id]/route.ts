import { ok, withAdmin } from '@/lib/api';
import { newsItemPatchSchema } from '@/lib/validators/news';
import { newsService } from '@/services/news.service';

export const PATCH = withAdmin<{ id: string }>(async (req, ctx) => {
  const { id } = await ctx.params;
  const body = await req.json();
  const patch = newsItemPatchSchema.parse(body);
  const result = await newsService.patchNewsItem(id, patch);
  return ok(result);
});
