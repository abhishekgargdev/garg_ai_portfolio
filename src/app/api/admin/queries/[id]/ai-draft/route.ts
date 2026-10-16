import { ok, withAdmin } from '@/lib/api';
import { queryAiDraftSchema } from '@/lib/validators/queries';
import { queryService } from '@/services/query.service';

export const POST = withAdmin<{ id: string }>(async (req, { params }) => {
  const raw = await req.json();
  const parsed = queryAiDraftSchema.parse(raw);
  const draft = await queryService.generateAiDraft(params.id, parsed);
  return ok(draft);
});
