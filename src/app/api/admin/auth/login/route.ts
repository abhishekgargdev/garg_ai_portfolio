import { ERROR_CODES } from '@/constants/errors';
import { LOGIN_MAX_ATTEMPTS, LOGIN_WINDOW_SECONDS } from '@/constants/routes';
import { getClientIp, ok, withHandler } from '@/lib/api';
import {
  buildSessionCookieOptions,
  signAdminSessionToken,
  verifyAdminCredentials,
} from '@/lib/auth/session';
import { AppError } from '@/lib/errors';
import { checkRateLimit, hashIdentifier } from '@/lib/rateLimit';
import { adminLoginSchema } from '@/lib/validators/auth';
import { auditLogRepository } from '@/repositories/audit-log.repository';

export const POST = withHandler(async (req) => {
  const clientIp = getClientIp(req);
  const userAgent = (req.headers.get('user-agent') ?? '').slice(0, 300);
  const ipHash = hashIdentifier(clientIp);

  const rate = await checkRateLimit(
    'admin-login',
    clientIp,
    LOGIN_MAX_ATTEMPTS,
    LOGIN_WINDOW_SECONDS,
  );
  if (!rate.allowed) {
    throw new AppError(
      ERROR_CODES.RATE_LIMITED,
      `Too many login attempts. Try again in ${Math.ceil(rate.resetInSeconds / 60)} minute(s).`,
      429,
    );
  }

  const raw = await req.json();
  const parsed = adminLoginSchema.parse(raw);

  if (!verifyAdminCredentials(parsed.email, parsed.password)) {
    await auditLogRepository.record({
      action: 'auth.login.failed',
      outcome: 'failure',
      actorEmail: parsed.email,
      entity: 'auth',
      ipHash,
      userAgent,
      rememberMe: parsed.rememberMe,
      reason: 'Invalid credentials',
    });
    throw new AppError(ERROR_CODES.UNAUTHORIZED, 'Invalid email or password', 401);
  }

  let sessionDurationDays = 7;
  try {
    const { isDatabaseConfigured } = await import('@/lib/db');
    if (isDatabaseConfigured()) {
      const { settingsRepository } = await import('@/repositories/settings.repository');
      const settings = await settingsRepository.getOrCreate();
      sessionDurationDays = settings.sessionDurationDays || 7;
      if (settings.twoFactorEnabled && settings.twoFactorSecretEncrypted) {
        if (!parsed.totpCode) {
          throw new AppError(
            ERROR_CODES.TOTP_REQUIRED,
            'Enter your 6-digit authenticator code to complete sign-in.',
            401,
          );
        }
        const { decrypt } = await import('@/lib/crypto');
        const { verifyTotpCode } = await import('@/lib/auth');
        const secret = decrypt(settings.twoFactorSecretEncrypted);
        if (!verifyTotpCode(parsed.totpCode, secret)) {
          throw new AppError(ERROR_CODES.UNAUTHORIZED, 'Invalid 6-digit authenticator code.', 401);
        }
      }
    }
  } catch (err) {
    if (err instanceof AppError) throw err;
  }

  const { token, maxAge } = await signAdminSessionToken(parsed.email, parsed.rememberMe, {
    sessionDurationDays,
    ipHash,
    userAgent,
  });

  await auditLogRepository.record({
    action: 'auth.login.success',
    outcome: 'success',
    actorEmail: parsed.email,
    entity: 'auth',
    ipHash,
    userAgent,
    rememberMe: parsed.rememberMe,
    reason: 'Admin session created',
  });

  const res = ok({
    authenticated: true,
    email: parsed.email,
    role: 'admin' as const,
  });
  res.cookies.set(buildSessionCookieOptions(maxAge).name, token, buildSessionCookieOptions(maxAge));
  return res;
});
