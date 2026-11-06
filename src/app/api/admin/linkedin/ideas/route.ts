import { ok, withAdmin } from '@/lib/api';
import { contentIdeasQuerySchema } from '@/lib/validators/linkedin';
import { linkedinService } from '@/services/linkedin.service';

export const GET = withAdmin(async (req) => {
  const raw = {
    sourceType: req.nextUrl.searchParams.get('sourceType') ?? undefined,
    used: req.nextUrl.searchParams.get('used') ?? undefined,
    search: req.nextUrl.searchParams.get('search') ?? undefined,
    limit: req.nextUrl.searchParams.get('limit') ?? undefined,
  };
  const filters = contentIdeasQuerySchema.parse(raw);
  const data = await linkedinService.listIdeasWithCelebrations(filters);
  return ok(data);
});

export const POST = withAdmin(async () => {
  const result = await linkedinService.refreshAllIdeas();
  return ok(result);
});
