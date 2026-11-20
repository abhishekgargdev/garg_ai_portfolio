import { ok, withHandler } from '@/lib/api';
import { assertCronAuthorized } from '@/lib/cron';
import { backupService } from '@/services/backup.service';

export const POST = withHandler(async (req) => {
  assertCronAuthorized(req);
  const result = await backupService.runCloudinarySnapshot('cron', 'cron:backup-weekly');
  return ok(result);
});

export const GET = withHandler(async (req) => {
  assertCronAuthorized(req);
  const result = await backupService.runCloudinarySnapshot('cron', 'cron:backup-weekly');
  return ok(result);
});
