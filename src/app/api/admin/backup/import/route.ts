import { ok, withAdmin } from '@/lib/api';
import { backupImportPayloadSchema } from '@/lib/validators/system';
import { backupService } from '@/services/backup.service';

export const POST = withAdmin(async (req, ctx) => {
  const body = backupImportPayloadSchema.parse(await req.json());
  const result = await backupService.importSnapshot(body, ctx.actor);
  return ok(result);
});
