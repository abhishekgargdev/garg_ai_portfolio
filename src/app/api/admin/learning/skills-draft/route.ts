import { ok, withAdmin } from '@/lib/api';
import { addDraftSkillInputSchema } from '@/lib/validators/learning';
import { learningService } from '@/services/learning.service';

export const POST = withAdmin(async (req) => {
  const body = await req.json();
  const parsed = addDraftSkillInputSchema.parse(body);
  const created = await learningService.addLearnedSkillAsDraft(parsed);
  return ok(created, { draftOnly: true }, 201);
});
