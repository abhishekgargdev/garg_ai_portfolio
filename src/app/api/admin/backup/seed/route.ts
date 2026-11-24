import { ok, withAdmin } from '@/lib/api';
import { backupSeedSchema } from '@/lib/validators/system';
import { backupService } from '@/services/backup.service';

export const POST = withAdmin(async (req, ctx) => {
  const raw = await req.json().catch(() => ({}));
  const body = backupSeedSchema.parse(raw);
  const result = await backupService.seedFromSamples(body, ctx.actor);
  return ok(result);
});
