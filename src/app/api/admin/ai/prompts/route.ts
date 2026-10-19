import { ok, withAdmin } from '@/lib/api';
import { aiPromptRevertSchema, aiPromptUpdateSchema } from '@/lib/validators/system';
import { aiHubService } from '@/services/ai-hub.service';

export const PUT = withAdmin(async (req, ctx) => {
  const body = aiPromptUpdateSchema.parse(await req.json());
  const saved = await aiHubService.updatePrompt(body, ctx.actor);
  return ok(saved);
});

export const POST = withAdmin(async (req, ctx) => {
  const body = aiPromptRevertSchema.parse(await req.json());
  const reverted = await aiHubService.revertPrompt(body, ctx.actor);
  return ok(reverted);
});
