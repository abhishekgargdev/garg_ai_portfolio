import { getClientIp, ok, withAdmin } from '@/lib/api';
import { hashIdentifier } from '@/lib/rateLimit';
import { connectedAccountPatchSchema } from '@/lib/validators/connections';
import { auditLogRepository } from '@/repositories/audit-log.repository';
import { tokenService } from '@/services/token.service';

export const PATCH = withAdmin<{ id: string }>(async (req, ctx) => {
  const { id } = await ctx.params;
  const body = await req.json();
  const parsed = connectedAccountPatchSchema.parse(body);
  const updated = await tokenService.patchAccountSettings(id, parsed);

  await auditLogRepository.record({
    action: 'connections.update',
    outcome: 'success',
    actorEmail: ctx.session.email,
    ipHash: hashIdentifier(getClientIp(req)),
    userAgent: (req.headers.get('user-agent') ?? '').slice(0, 300),
    reason: `Updated alertByEmail=${String(updated.alertByEmail)} for ${updated.provider}:${updated.email || updated.name}`,
  });

  const res = ok(updated);
  res.headers.set('Cache-Control', 'no-store');
  return res;
});

export const DELETE = withAdmin<{ id: string }>(async (req, ctx) => {
  const { id } = await ctx.params;
  await tokenService.disconnectAccount(id);

  await auditLogRepository.record({
    action: 'connections.disconnect',
    outcome: 'success',
    actorEmail: ctx.session.email,
    ipHash: hashIdentifier(getClientIp(req)),
    userAgent: (req.headers.get('user-agent') ?? '').slice(0, 300),
    reason: `Revoked and disconnected account ${id}`,
  });

  const res = ok({ disconnected: true, id });
  res.headers.set('Cache-Control', 'no-store');
  return res;
});
