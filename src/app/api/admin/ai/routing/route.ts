import { ok, withAdmin } from '@/lib/api';
import { aiRoutingUpdateSchema } from '@/lib/validators/system';
import { aiHubService } from '@/services/ai-hub.service';

export const PUT = withAdmin(async (req, ctx) => {
  const body = aiRoutingUpdateSchema.parse(await req.json());
  const updated = await aiHubService.updateRouting(body, ctx.actor);
  return ok(updated);
});
