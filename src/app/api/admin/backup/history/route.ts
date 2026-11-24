import { ok, withAdmin } from '@/lib/api';
import { backupService } from '@/services/backup.service';

export const GET = withAdmin(async () => {
  const data = await backupService.listHistory();
  return ok(data);
});

export const POST = withAdmin(async (_req, ctx) => {
  const result = await backupService.runCloudinarySnapshot('manual', ctx.actor.email);
  return ok(result, null, 201);
});
