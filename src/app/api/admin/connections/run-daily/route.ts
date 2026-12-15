import { getClientIp, ok, withAdmin } from '@/lib/api';
import { hashIdentifier } from '@/lib/rateLimit';
import { runDailyJobBodySchema } from '@/lib/validators/connections';
import { auditLogRepository } from '@/repositories/audit-log.repository';
import { runUnifiedDailyCron } from '@/services/tokenHealth.service';

export const maxDuration = 60;

export const POST = withAdmin(async (req, ctx) => {
  const raw = await req.json().catch(() => ({}));
  const parsed = runDailyJobBodySchema.parse(raw);

  const result = await runUnifiedDailyCron(parsed.task, {
    dryRun: parsed.dryRun,
    batch: parsed.batch,
    resumeFromCursor: parsed.resumeFromCursor,
  });

  await auditLogRepository.record({
    action: 'connections.cron.manual_run',
    outcome: result.status === 'error' ? 'failure' : 'success',
    actorEmail: ctx.session.email,
    ipHash: hashIdentifier(getClientIp(req)),
    userAgent: (req.headers.get('user-agent') ?? '').slice(0, 300),
    reason: `Manual daily cron run (${parsed.task}/${parsed.batch}${parsed.dryRun ? ', dryRun' : ''}): ${result.status} in ${result.durationMs}ms`,
  });

  const res = ok(result);
  res.headers.set('Cache-Control', 'no-store');
  return res;
});
