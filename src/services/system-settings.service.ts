import QRCode from 'qrcode';
import { getEnv, getPublicSiteUrl } from '@/config/env';
import { AI_PROVIDERS } from '@/constants/ai';
import { CACHE_KEYS } from '@/constants/cache';
import { ERROR_CODES } from '@/constants/errors';
import { DEFAULT_SECTION_ORDER, DEFAULT_SECTION_VISIBILITY } from '@/constants/sections';
import { CRON_JOB_KEYS, type CronJobKey } from '@/constants/system';
import { resetAllProviderCooldowns } from '@/lib/ai/keyPool';
import { invalidateAiRoutingCache } from '@/lib/ai/router';
import { createTotpSetup, verifyTotpCode } from '@/lib/auth';
import {
  getCurrentSessionVersion,
  listActiveAdminSessions,
  rotateAdminSessionVersion,
} from '@/lib/auth/session';
import { isCloudinaryConfigured } from '@/lib/cloudinary';
import { decrypt, encrypt, sha256Hex } from '@/lib/crypto';
import { isDatabaseConfigured } from '@/lib/db';
import { AppError } from '@/lib/errors';
import { isMailerConfigured, sendMail } from '@/lib/mailer';
import { normalizeNavigationConfig } from '@/lib/navigation/filter';
import { getRedis, isRedisConfigured } from '@/lib/redis';
import {
  DEFAULT_BACKUP_SCHEDULE,
  DEFAULT_CRON_SWITCHES,
  DEFAULT_PWA_SETTINGS,
} from '@/models/settings.model';
import { auditLogRepository } from '@/repositories/audit-log.repository';
import { systemRepository } from '@/repositories/system.repository';
import type {
  DangerZoneActionInput,
  SystemSettingsDto,
  UpdateSystemSettingsInput,
} from '@/types/system';

interface AuditActor {
  email: string;
  ipHash: string;
  userAgent: string;
  sessionId?: string;
}

const inMemoryPendingTwoFactor = new Map<string, { secret: string; expiresAt: number }>();

export const systemSettingsService = {
  async getMaintenanceState(): Promise<{
    enabled: boolean;
    siteName: string;
    message: string;
    contactEmail: string;
  }> {
    const redis = getRedis();
    try {
      const cached = await redis.get<{
        enabled: boolean;
        siteName: string;
        message: string;
        contactEmail: string;
      }>(CACHE_KEYS.maintenanceState());
      if (cached && typeof cached.enabled === 'boolean') {
        return cached;
      }
    } catch {
      // Fallback to settings repository
    }

    const settings = await systemRepository.getSettings();
    const state = {
      enabled: Boolean(settings.maintenanceMode),
      siteName: settings.siteName || 'Abhishek Garg',
      message:
        settings.maintenanceMessage ||
        'Scheduled portfolio upgrade in progress. Fresh case studies will be back shortly.',
      contactEmail: settings.contactEmail || 'abhishekgarg959@gmail.com',
    };

    await redis.set(CACHE_KEYS.maintenanceState(), state, { ex: 60 }).catch(() => {});
    return state;
  },

  async isCronEnabled(jobKey: CronJobKey): Promise<boolean> {
    const redis = getRedis();
    try {
      const cached = await redis.get<Record<CronJobKey, boolean>>(CACHE_KEYS.cronSwitches());
      if (cached && typeof cached[jobKey] === 'boolean') {
        return cached[jobKey];
      }
    } catch {
      // Fallback to settings
    }
    const settings = await systemRepository.getSettings();
    const switches = { ...DEFAULT_CRON_SWITCHES, ...(settings.cronSwitches ?? {}) };
    await redis.set(CACHE_KEYS.cronSwitches(), switches, { ex: 60 }).catch(() => {});
    return switches[jobKey] !== false;
  },

  async getSettings(currentSessionId?: string): Promise<SystemSettingsDto> {
    const env = getEnv();
    const [settings, sessionVersion, activeSessions] = await Promise.all([
      systemRepository.getSettings(),
      getCurrentSessionVersion(),
      listActiveAdminSessions(currentSessionId),
    ]);

    const environmentChecks = [
      { key: 'MONGODB_URI', label: 'MongoDB Database', configured: isDatabaseConfigured() },
      { key: 'UPSTASH_REDIS', label: 'Upstash Redis Cache', configured: isRedisConfigured() },
      {
        key: 'JWT_SECRET',
        label: 'JWT Session Signing Secret',
        configured: Boolean(env.JWT_SECRET && env.JWT_SECRET.length >= 16),
      },
      {
        key: 'ENCRYPTION_KEY',
        label: 'AES-256 Encryption Key',
        configured: Boolean(env.ENCRYPTION_KEY),
      },
      {
        key: 'CLOUDINARY',
        label: 'Cloudinary Media & Raw Storage',
        configured: isCloudinaryConfigured(),
      },
      { key: 'SMTP', label: 'Nodemailer SMTP Transport', configured: isMailerConfigured() },
      { key: 'CRON_SECRET', label: 'Cron Bearer Secret', configured: Boolean(env.CRON_SECRET) },
      {
        key: 'WEB_PUSH_VAPID',
        label: 'Web Push VAPID Keys',
        configured: Boolean(env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY),
      },
    ];

    return {
      siteName: settings.siteName,
      tagline: settings.tagline,
      contactEmail: settings.contactEmail ?? 'abhishekgarg959@gmail.com',
      availability: settings.availability ?? '',
      socials: settings.socials ?? [],
      sectionOrder:
        settings.sectionOrder?.length > 0 ? settings.sectionOrder : [...DEFAULT_SECTION_ORDER],
      sectionVisibility: {
        ...DEFAULT_SECTION_VISIBILITY,
        ...(settings.sectionVisibility ?? {}),
      },
      themeDefault: settings.themeDefault ?? 'dark',
      maintenanceMode: Boolean(settings.maintenanceMode),
      maintenanceMessage: settings.maintenanceMessage ?? '',
      twoFactorEnabled: Boolean(settings.twoFactorEnabled),
      sessionDurationDays: settings.sessionDurationDays ?? 7,
      sessionVersion,
      cronSwitches: {
        ...DEFAULT_CRON_SWITCHES,
        ...(settings.cronSwitches ?? {}),
      },
      backupSchedule: {
        ...DEFAULT_BACKUP_SCHEDULE,
        ...(settings.backupSchedule ?? {}),
      },
      activeSessions,
      environmentChecks,
      smtpConfigured: isMailerConfigured(),
      cloudinaryConfigured: isCloudinaryConfigured(),
      navigation: normalizeNavigationConfig(settings.navigation),
      pwa: {
        ...DEFAULT_PWA_SETTINGS,
        ...(settings.pwa ?? {}),
      },
    };
  },

  async updateSettings(
    input: UpdateSystemSettingsInput,
    actor: AuditActor,
  ): Promise<SystemSettingsDto> {
    const before = await systemRepository.getSettings();
    const mergedSectionVisibility = input.sectionVisibility
      ? {
          ...DEFAULT_SECTION_VISIBILITY,
          ...(before.sectionVisibility ?? {}),
          ...input.sectionVisibility,
        }
      : undefined;
    const mergedCronSwitches = input.cronSwitches
      ? {
          ...DEFAULT_CRON_SWITCHES,
          ...(before.cronSwitches ?? {}),
          ...input.cronSwitches,
        }
      : undefined;

    const rawNavigation = input.navigation;
    const rawPwa = input.pwa;
    const restInput = { ...input };
    delete restInput.sectionVisibility;
    delete restInput.cronSwitches;
    delete restInput.navigation;
    delete restInput.pwa;

    const normalizedNavigation = rawNavigation
      ? normalizeNavigationConfig(rawNavigation)
      : undefined;
    const mergedPwa = rawPwa
      ? {
          ...DEFAULT_PWA_SETTINGS,
          ...(before.pwa ?? {}),
          ...rawPwa,
        }
      : undefined;

    const updated = await systemRepository.updateSettings({
      ...restInput,
      ...(mergedSectionVisibility ? { sectionVisibility: mergedSectionVisibility } : {}),
      ...(mergedCronSwitches ? { cronSwitches: mergedCronSwitches } : {}),
      ...(normalizedNavigation ? { navigation: normalizedNavigation } : {}),
      ...(mergedPwa ? { pwa: mergedPwa } : {}),
    });

    const redis = getRedis();
    await Promise.all([
      redis.del(CACHE_KEYS.publicSettings()),
      redis.del(CACHE_KEYS.publicHome()),
      redis.del(CACHE_KEYS.settings()),
      redis.del(CACHE_KEYS.maintenanceState()),
      redis.del(CACHE_KEYS.cronSwitches()),
    ]).catch(() => {});

    const action =
      typeof input.maintenanceMode === 'boolean' && input.maintenanceMode !== before.maintenanceMode
        ? 'settings.maintenance'
        : 'settings.update';

    await auditLogRepository.record({
      action,
      outcome: 'success',
      actorEmail: actor.email,
      entity: 'settings',
      entityId: 'global',
      before: {
        siteName: before.siteName,
        themeDefault: before.themeDefault,
        maintenanceMode: before.maintenanceMode,
        sessionDurationDays: before.sessionDurationDays,
        cronSwitches: before.cronSwitches,
      },
      after: {
        siteName: updated.siteName,
        themeDefault: updated.themeDefault,
        maintenanceMode: updated.maintenanceMode,
        sessionDurationDays: updated.sessionDurationDays,
        cronSwitches: updated.cronSwitches,
      },
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason:
        action === 'settings.maintenance'
          ? `Maintenance mode ${updated.maintenanceMode ? 'enabled' : 'disabled'}`
          : 'Updated system settings',
    });

    return this.getSettings(actor.sessionId);
  },

  async startTwoFactorSetup(actor: AuditActor): Promise<{
    qrDataUrl: string;
    manualKey: string;
    otpauthUrl: string;
  }> {
    const { secret, otpauthUrl } = createTotpSetup(actor.email);
    const emailHash = sha256Hex(actor.email);
    const encryptedPending = encrypt(secret);

    inMemoryPendingTwoFactor.set(emailHash, {
      secret: encryptedPending,
      expiresAt: Date.now() + 10 * 60 * 1000,
    });
    await getRedis()
      .set(CACHE_KEYS.adminPendingTwoFactor(emailHash), encryptedPending, { ex: 600 })
      .catch(() => {});

    // Generate QR locally on the server as a PNG data URI (never send TOTP secret to external QR APIs)
    const qrDataUrl = await QRCode.toDataURL(otpauthUrl, {
      width: 240,
      margin: 2,
      color: { dark: '#050A14', light: '#F8FAFC' },
    });

    return {
      qrDataUrl,
      manualKey: secret,
      otpauthUrl,
    };
  },

  async verifyAndEnableTwoFactor(code: string, actor: AuditActor): Promise<{ enabled: true }> {
    const emailHash = sha256Hex(actor.email);
    let encryptedPending: string | null = null;
    try {
      encryptedPending = await getRedis().get<string>(CACHE_KEYS.adminPendingTwoFactor(emailHash));
    } catch {
      // Fallback to in-memory
    }
    if (!encryptedPending) {
      const mem = inMemoryPendingTwoFactor.get(emailHash);
      if (mem && mem.expiresAt > Date.now()) {
        encryptedPending = mem.secret;
      }
    }

    if (!encryptedPending) {
      throw AppError.validation(
        'Two-factor setup session expired. Click "Generate 2FA QR" to start again.',
      );
    }

    const secret = decrypt(encryptedPending);
    if (!verifyTotpCode(code, secret)) {
      throw AppError.validation('Invalid 6-digit authenticator code. Verify your device clock and try again.');
    }

    await systemRepository.updateSettings({
      twoFactorEnabled: true,
      twoFactorSecretEncrypted: encryptedPending,
    });

    inMemoryPendingTwoFactor.delete(emailHash);
    await getRedis().del(CACHE_KEYS.adminPendingTwoFactor(emailHash)).catch(() => {});

    await auditLogRepository.record({
      action: 'settings.2fa.enable',
      outcome: 'success',
      actorEmail: actor.email,
      entity: 'security',
      entityId: 'totp',
      before: { twoFactorEnabled: false },
      after: { twoFactorEnabled: true },
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: 'Enabled TOTP two-factor authentication',
    });

    return { enabled: true };
  },

  async disableTwoFactor(code: string, actor: AuditActor): Promise<{ enabled: false }> {
    const settings = await systemRepository.getSettings();
    if (!settings.twoFactorEnabled || !settings.twoFactorSecretEncrypted) {
      return { enabled: false };
    }
    const secret = decrypt(settings.twoFactorSecretEncrypted);
    if (!verifyTotpCode(code, secret)) {
      throw AppError.validation('Invalid 6-digit code. Current authenticator code is required to disable 2FA.');
    }

    await systemRepository.updateSettings({
      twoFactorEnabled: false,
      twoFactorSecretEncrypted: undefined,
    });

    await auditLogRepository.record({
      action: 'settings.2fa.disable',
      outcome: 'success',
      actorEmail: actor.email,
      entity: 'security',
      entityId: 'totp',
      before: { twoFactorEnabled: true },
      after: { twoFactorEnabled: false },
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: 'Disabled TOTP two-factor authentication',
    });

    return { enabled: false };
  },

  async revokeAllSessions(actor: AuditActor): Promise<{ sessionVersion: number }> {
    const beforeVersion = await getCurrentSessionVersion();
    const nextVersion = await rotateAdminSessionVersion();

    await auditLogRepository.record({
      action: 'settings.sessions.revoke',
      outcome: 'success',
      actorEmail: actor.email,
      entity: 'security',
      entityId: 'sessions',
      before: { sessionVersion: beforeVersion },
      after: { sessionVersion: nextVersion },
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: 'Rotated sessionVersion to log out all active admin sessions',
    });

    return { sessionVersion: nextVersion };
  },

  async testSmtp(recipientEmail: string, actor: AuditActor): Promise<{ messageId: string }> {
    if (!isMailerConfigured()) {
      throw new AppError(
        ERROR_CODES.CONFIG_MISSING,
        'SMTP credentials (SMTP_HOST, SMTP_USER, SMTP_PASS) are not configured in server secrets.',
        503,
      );
    }

    const result = await sendMail({
      to: recipientEmail,
      subject: 'Abhishek Garg Portfolio — SMTP Diagnostic Test',
      template: 'generic-reply',
      data: {
        siteUrl: getPublicSiteUrl(),
        heading: 'SMTP Configuration Verified',
        body: `This diagnostic email confirms that Nodemailer SMTP transport is working properly.\n\nTriggered by: ${actor.email}\nTimestamp (UTC): ${new Date().toISOString()}`,
      },
    });

    return result;
  },

  async runDangerAction(
    input: DangerZoneActionInput,
    actor: AuditActor,
  ): Promise<{ action: string; summary: string }> {
    const expectedPhrases: Record<DangerZoneActionInput['action'], string> = {
      flush_cache: 'FLUSH CACHE',
      clear_analytics: 'CLEAR ANALYTICS',
      reset_ai_cooldowns: 'RESET AI',
    };

    if (input.confirmationText.trim().toUpperCase() !== expectedPhrases[input.action]) {
      throw AppError.validation(
        `Confirmation text mismatch. Type "${expectedPhrases[input.action]}" to proceed.`,
      );
    }

    let summary = '';
    if (input.action === 'flush_cache') {
      const redis = getRedis();
      await Promise.all([
        redis.del(CACHE_KEYS.publicSettings()),
        redis.del(CACHE_KEYS.publicHome()),
        redis.del(CACHE_KEYS.publicProfile()),
        redis.del(CACHE_KEYS.settings()),
        redis.del(CACHE_KEYS.maintenanceState()),
        redis.del(CACHE_KEYS.cronSwitches()),
        invalidateAiRoutingCache(),
      ]).catch(() => {});
      summary = 'Cleared Redis public settings, home, profile, and AI routing caches.';
    } else if (input.action === 'clear_analytics') {
      const removed = await systemRepository.purgeAllTracks();
      summary = `Purged ${removed} anonymous analytics record(s) from the Track collection.`;
    } else if (input.action === 'reset_ai_cooldowns') {
      const cleared = await resetAllProviderCooldowns(AI_PROVIDERS);
      summary = `Cleared Redis cooldown and dead-key markers for ${cleared} configured AI key slot(s).`;
    }

    await auditLogRepository.record({
      action: 'settings.danger',
      outcome: 'success',
      actorEmail: actor.email,
      entity: 'danger_zone',
      entityId: input.action,
      after: { action: input.action, summary },
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: summary,
    });

    return { action: input.action, summary };
  },

  getCronJobKeys(): readonly CronJobKey[] {
    return CRON_JOB_KEYS;
  },
};
