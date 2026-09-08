import type { NextRequest } from 'next/server';
import { ERROR_CODES } from '@/constants/errors';
import { AppError } from '@/lib/errors';
import {
  checkLoginLockout,
  clearFailedLoginAttempts,
  formatLockoutRemaining,
  getAdminSessionFromRequest,
  getConfiguredAdminCredentials,
  hashPassword,
  recordFailedLoginAttempt,
  signAdminToken,
  verifyAdminCredentials,
  verifyTotpCode,
} from '@/lib/auth';
import { decrypt } from '@/lib/crypto';
import { isDatabaseConfigured } from '@/lib/db';
import { extractClientIp, hashIdentifier } from '@/lib/rateLimit';
import { auditLogRepository } from '@/repositories/audit-log.repository';
import { settingsRepository } from '@/repositories/settings.repository';
import type { LoginInput } from '@/lib/validators/auth';
import type { AuthSessionInfo } from '@/types/auth';

// Ephemeral in-memory claim fallback only when neither ADMIN_PASSWORD_HASH nor MongoDB is configured yet
let inMemoryClaimedHash: string | null = null;
let inMemoryClaimedEmail: string | null = null;

function extractAuditContext(req: NextRequest): { ipHash: string; userAgent: string } {
  const ip = extractClientIp(req);
  const ipHash = hashIdentifier(ip);
  const userAgent = (req.headers.get('user-agent') ?? '').slice(0, 300);
  return { ipHash, userAgent };
}

async function resolveAdminCredentialState(): Promise<{
  email: string;
  passwordHash: string | null;
  twoFactorEnabled: boolean;
  twoFactorSecretEncrypted?: string;
  needsBootstrap: boolean;
}> {
  const configured = getConfiguredAdminCredentials();
  const configuredEmail = configured.email || 'abhishekgarg959@gmail.com';

  let twoFactorEnabled = false;
  let twoFactorSecretEncrypted: string | undefined;
  let dbClaimedHash: string | undefined;

  if (isDatabaseConfigured()) {
    try {
      const settings = await settingsRepository.getOrCreate();
      twoFactorEnabled = settings.twoFactorEnabled;
      twoFactorSecretEncrypted = settings.twoFactorSecretEncrypted;
      dbClaimedHash = settings.claimedAdminPasswordHash;
    } catch {
      // Proceed with env credentials if DB is transiently unreachable during login
    }
  }

  // Env ADMIN_PASSWORD_HASH always takes precedence over any claimed fallback hash
  const activeHash = configured.passwordHash || dbClaimedHash || inMemoryClaimedHash || null;
  const activeEmail = configured.email || inMemoryClaimedEmail || configuredEmail;

  return {
    email: activeEmail,
    passwordHash: activeHash,
    twoFactorEnabled,
    twoFactorSecretEncrypted,
    needsBootstrap: !activeHash,
  };
}

export interface LoginResult {
  token: string;
  email: string;
  rememberMe: boolean;
}

export const authService = {
  /**
   * Returns current session status along with 2FA and first-run bootstrap state for GET /api/auth/me.
   */
  async getSessionInfo(req: NextRequest): Promise<AuthSessionInfo> {
    const [session, state] = await Promise.all([
      getAdminSessionFromRequest(req),
      resolveAdminCredentialState(),
    ]);

    return {
      authenticated: Boolean(session),
      email: session?.email ?? null,
      role: session ? session.role : null,
      rememberMe: Boolean(session?.rememberMe),
      expiresAt: session?.exp ? new Date(session.exp * 1000).toISOString() : null,
      twoFactorEnabled: state.twoFactorEnabled,
      needsBootstrap: state.needsBootstrap,
    };
  },

  async getBootstrapStatus(): Promise<{
    needsBootstrap: boolean;
    configuredEmail: string;
    twoFactorEnabled: boolean;
  }> {
    const state = await resolveAdminCredentialState();
    return {
      needsBootstrap: state.needsBootstrap,
      configuredEmail: state.email,
      twoFactorEnabled: state.twoFactorEnabled,
    };
  },

  /**
   * One-time atomic admin password claim when ADMIN_PASSWORD_HASH is unset in env.
   * Locks itself immediately once claimed or whenever ADMIN_PASSWORD_HASH is configured.
   */
  async claimInitialPassword(
    req: NextRequest,
    input: { email: string; password: string; rememberMe?: boolean },
  ): Promise<LoginResult> {
    const state = await resolveAdminCredentialState();
    if (!state.needsBootstrap) {
      throw AppError.forbidden('Admin credentials are already configured.');
    }

    const normalizedEmail = input.email.trim().toLowerCase();
    const hashed = await hashPassword(input.password);
    const rememberMe = Boolean(input.rememberMe);

    if (isDatabaseConfigured()) {
      await settingsRepository.update({ claimedAdminPasswordHash: hashed });
    } else {
      inMemoryClaimedHash = hashed;
      inMemoryClaimedEmail = normalizedEmail;
    }

    const token = await signAdminToken({
      sub: 'admin-primary',
      email: normalizedEmail,
      role: 'admin',
      rememberMe,
    });

    const { ipHash, userAgent } = extractAuditContext(req);
    await auditLogRepository.record({
      action: 'auth.bootstrap.claim',
      outcome: 'success',
      actorEmail: normalizedEmail,
      ipHash,
      userAgent,
      rememberMe,
      reason: 'initial_admin_claim',
    });

    return { token, email: normalizedEmail, rememberMe };
  },

  /**
   * Authenticates the single portfolio admin using constant-time email + bcrypt verification,
   * Redis rate limiting & lockout with remaining time, optional TOTP verification,
   * and AuditLog recording for every successful or failed attempt.
   */
  async login(req: NextRequest, input: LoginInput): Promise<LoginResult> {
    const email = input.email.trim().toLowerCase();
    const rememberMe = Boolean(input.rememberMe);
    const { ipHash, userAgent } = extractAuditContext(req);

    const lockout = await checkLoginLockout(req, email);
    if (lockout.locked) {
      await auditLogRepository.record({
        action: 'auth.login.locked',
        outcome: 'failure',
        actorEmail: email,
        ipHash,
        userAgent,
        rememberMe,
        reason: 'rate_limit_lockout',
      });
      throw new AppError(
        ERROR_CODES.RATE_LIMITED,
        `Too many failed sign-in attempts. Try again in ${formatLockoutRemaining(lockout.retryAfterSeconds)}.`,
        429,
        { retryAfterSeconds: lockout.retryAfterSeconds },
      );
    }

    const state = await resolveAdminCredentialState();
    if (!state.passwordHash) {
      throw new AppError(
        ERROR_CODES.CONFIG_MISSING,
        'Admin password is not configured yet. Set ADMIN_PASSWORD_HASH in environment secrets.',
        503,
      );
    }

    const credentialsValid = await verifyAdminCredentials(
      email,
      state.email,
      input.password,
      state.passwordHash,
    );

    if (!credentialsValid) {
      const attemptState = await recordFailedLoginAttempt(req, email);
      await auditLogRepository.record({
        action: 'auth.login.failed',
        outcome: 'failure',
        actorEmail: email,
        ipHash,
        userAgent,
        rememberMe,
        reason: 'invalid_credentials',
      });

      if (attemptState.remainingAttempts <= 0) {
        throw new AppError(
          ERROR_CODES.RATE_LIMITED,
          `Too many failed sign-in attempts. Try again in ${formatLockoutRemaining(attemptState.retryAfterSeconds)}.`,
          429,
          { retryAfterSeconds: attemptState.retryAfterSeconds },
        );
      }

      // Generic error without revealing whether email or password was incorrect
      throw new AppError(ERROR_CODES.UNAUTHORIZED, 'Invalid credentials', 401, {
        remainingAttempts: attemptState.remainingAttempts,
      });
    }

    if (state.twoFactorEnabled && state.twoFactorSecretEncrypted) {
      if (!input.totpCode) {
        throw new AppError(
          ERROR_CODES.TOTP_REQUIRED,
          'Enter the 6-digit authenticator code to complete sign-in.',
          401,
        );
      }

      const decryptedSecret = decrypt(state.twoFactorSecretEncrypted);
      if (!verifyTotpCode(input.totpCode, decryptedSecret)) {
        const attemptState = await recordFailedLoginAttempt(req, email);
        await auditLogRepository.record({
          action: 'auth.login.failed',
          outcome: 'failure',
          actorEmail: email,
          ipHash,
          userAgent,
          rememberMe,
          reason: 'invalid_totp',
        });

        if (attemptState.remainingAttempts <= 0) {
          throw new AppError(
            ERROR_CODES.RATE_LIMITED,
            `Too many failed sign-in attempts. Try again in ${formatLockoutRemaining(attemptState.retryAfterSeconds)}.`,
            429,
            { retryAfterSeconds: attemptState.retryAfterSeconds },
          );
        }

        throw new AppError(ERROR_CODES.UNAUTHORIZED, 'Invalid credentials', 401, {
          remainingAttempts: attemptState.remainingAttempts,
        });
      }
    }

    await clearFailedLoginAttempts(req, email);

    const token = await signAdminToken({
      sub: 'admin-primary',
      email: state.email,
      role: 'admin',
      rememberMe,
    });

    await auditLogRepository.record({
      action: 'auth.login.success',
      outcome: 'success',
      actorEmail: state.email,
      ipHash,
      userAgent,
      rememberMe,
      reason: state.twoFactorEnabled ? 'credentials_and_totp' : 'credentials',
    });

    return { token, email: state.email, rememberMe };
  },

  /**
   * Records an admin logout event to AuditLog.
   */
  async recordLogout(req: NextRequest): Promise<void> {
    const session = await getAdminSessionFromRequest(req);
    const { ipHash, userAgent } = extractAuditContext(req);
    await auditLogRepository.record({
      action: 'auth.logout',
      outcome: 'success',
      actorEmail: session?.email ?? '',
      ipHash,
      userAgent,
      rememberMe: Boolean(session?.rememberMe),
      reason: 'manual_signout',
    });
  },
};
