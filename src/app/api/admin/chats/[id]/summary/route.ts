import { ok, withAdmin } from '@/lib/api';
import { adminChatService } from '@/services/adminChat.service';

export const dynamic = 'force-dynamic';

export const POST = withAdmin<{ id: string }>(async (_req, { params, actor }) => {
  const result = await adminChatService.generateSummary(params.id, actor);
  return ok(result);
});
