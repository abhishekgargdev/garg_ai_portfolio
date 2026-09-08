import { AUTH_COOKIE_NAME } from '@/constants/routes';
import { ok, withAdmin } from '@/lib/api';
import { auditLogRepository } from '@/repositories/audit-log.repository';

export const POST = withAdmin(async (_req, { actor }) => {
  await auditLogRepository.record({
    action: 'auth.logout',
    outcome: 'success',
    actorEmail: actor.email,
    ipHash: actor.ipHash,
    userAgent: actor.userAgent,
    reason: 'Admin signed out',
  });

  const res = ok({ authenticated: false });
  res.cookies.set(AUTH_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
  return res;
});
