import { ok, withAdmin } from '@/lib/api';
import { queryBulkActionSchema } from '@/lib/validators/queries';
import { queryService } from '@/services/query.service';

export const POST = withAdmin(async (req, { actor }) => {
  const raw = await req.json();
  const parsed = queryBulkActionSchema.parse(raw);
  const result = await queryService.bulkAction(parsed, actor);
  return ok(result);
});
