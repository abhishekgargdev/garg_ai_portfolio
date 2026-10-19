import { ok, withAdmin } from '@/lib/api';
import { aiResetCooldownSchema } from '@/lib/validators/system';
import { aiHubService } from '@/services/ai-hub.service';

export const POST = withAdmin(async (req, ctx) => {
  const body = aiResetCooldownSchema.parse(await req.json());
  const result = await aiHubService.resetCooldown(body.provider, body.keyIndex, ctx.actor);
  return ok(result);
});
