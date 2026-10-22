import { ok, withAdmin } from '@/lib/api';
import { adminChatService } from '@/services/adminChat.service';

export const dynamic = 'force-dynamic';

export const GET = withAdmin(async () => {
  const coverage = await adminChatService.getKnowledgeCoverage();
  return ok(coverage);
});
