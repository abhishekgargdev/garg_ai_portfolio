import { ok, withAdmin } from '@/lib/api';
import { learningService } from '@/services/learning.service';

export const POST = withAdmin(async () => {
  const profile = await learningService.runSkillGapAnalysis();
  return ok(profile, { analyzedAt: profile.lastAnalyzedAt });
});
