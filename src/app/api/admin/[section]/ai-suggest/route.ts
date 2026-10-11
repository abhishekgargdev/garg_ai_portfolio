import { ok, withAdmin } from '@/lib/api';
import { aiSuggestRequestSchema } from '@/lib/validators/common';
import { sectionService } from '@/services/section.service';

export const POST = withAdmin<{ section: string }>(async (req, { params }) => {
  const raw = await req.json();
  const parsed = aiSuggestRequestSchema.parse(raw);
  const suggestion = await sectionService.aiSuggest(params.section, parsed);
  return ok(suggestion);
});
