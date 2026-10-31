import { ok, withAdmin } from '@/lib/api';
import { learningService } from '@/services/learning.service';

export const GET = withAdmin(async () => {
  const payload = await learningService.getWorkspaceState();
  return ok(payload, {
    todayDateKey: payload.todayDateKey,
    totalTopics: payload.allTopics.length,
  });
});
