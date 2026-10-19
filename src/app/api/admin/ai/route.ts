import { ok, withAdmin } from '@/lib/api';
import { aiHubService } from '@/services/ai-hub.service';

export const GET = withAdmin(async (req) => {
  const provider = req.nextUrl.searchParams.get('provider') ?? undefined;
  const task = req.nextUrl.searchParams.get('task') ?? undefined;
  const status = req.nextUrl.searchParams.get('status') ?? undefined;
  const overview = await aiHubService.getOverview({ provider, task, status });
  return ok(overview);
});
