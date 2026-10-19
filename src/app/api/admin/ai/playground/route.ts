import { ok, withAdmin } from '@/lib/api';
import { aiPlaygroundSchema } from '@/lib/validators/system';
import { aiHubService } from '@/services/ai-hub.service';

export const POST = withAdmin(async (req) => {
  const body = aiPlaygroundSchema.parse(await req.json());
  const result = await aiHubService.runPlayground(body);
  return ok(result);
});
