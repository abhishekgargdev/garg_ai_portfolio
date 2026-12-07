import { ok, withAdmin } from '@/lib/api';
import { targetBulkImportSchema } from '@/lib/validators/linkedin';
import { targetService } from '@/services/target.service';

export const POST = withAdmin(async (req, { actor }) => {
  const rawBody: unknown = await req.json();
  const normalized = Array.isArray(rawBody) ? { items: rawBody } : rawBody;
  const parsed = targetBulkImportSchema.parse(normalized);
  const result = await targetService.importTargets(parsed, actor);
  return ok(result, { imported: result.createdCount }, result.committed && result.createdCount > 0 ? 201 : 200);
});
