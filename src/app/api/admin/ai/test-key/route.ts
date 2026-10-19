import { ok, withAdmin } from '@/lib/api';
import { aiTestKeySchema } from '@/lib/validators/system';
import { aiHubService } from '@/services/ai-hub.service';

export const POST = withAdmin(async (req) => {
  const body = aiTestKeySchema.parse(await req.json());
  const result = await aiHubService.testKey(body.provider, body.keyIndex);
  return ok(result);
});
