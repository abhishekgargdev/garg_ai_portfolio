import { ok, withAdmin } from '@/lib/api';
import { profileSyncChecklistSchema } from '@/lib/validators/linkedin';
import { linkedinService } from '@/services/linkedin.service';

export const GET = withAdmin(async () => {
  const data = await linkedinService.getProfileSyncData();
  return ok(data);
});

export const POST = withAdmin(async () => {
  const data = await linkedinService.enhanceProfileSyncWithAi();
  return ok(data);
});

export const PATCH = withAdmin(async (req) => {
  const body = await req.json();
  const parsed = profileSyncChecklistSchema.parse(body);
  const completedIds = await linkedinService.saveProfileSyncChecklist(parsed.completedIds);
  return ok({ completedIds });
});
