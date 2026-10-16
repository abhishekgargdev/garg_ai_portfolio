import { ok, withAdmin } from '@/lib/api';
import { queryReplySchema } from '@/lib/validators/queries';
import { queryService } from '@/services/query.service';

export const POST = withAdmin<{ id: string }>(async (req, { params, actor }) => {
  const raw = await req.json();
  const parsed = queryReplySchema.parse(raw);
  const result = await queryService.replyToQuery(params.id, parsed, actor);
  return ok(result);
});
