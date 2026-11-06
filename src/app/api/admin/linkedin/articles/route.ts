import { ok, withAdmin } from '@/lib/api';
import { articleCreateSchema } from '@/lib/validators/linkedin';
import { linkedinService } from '@/services/linkedin.service';

export const GET = withAdmin(async () => {
  const articles = await linkedinService.listArticles();
  return ok({ items: articles }, { total: articles.length });
});

export const POST = withAdmin(async (req) => {
  const body = await req.json();
  const parsed = articleCreateSchema.parse(body);
  const created = await linkedinService.createArticle(parsed);
  return ok(created, {}, 201);
});
