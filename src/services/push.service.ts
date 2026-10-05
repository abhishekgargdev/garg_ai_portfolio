import * as webpush from 'web-push';
import { getEnv } from '@/config/env';
import { ERROR_CODES } from '@/constants/errors';
import {
  PUSH_EVENT_COOLDOWN_SECONDS,
  PUSH_MAX_CONSECUTIVE_FAILURES,
  type PushEventType,
} from '@/constants/push';
import { ADMIN_ROUTES } from '@/constants/routes';
import { sanitizeErrorMessage } from '@/lib/crypto';
import { AppError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { getRedis } from '@/lib/redis';
import {
  decryptPushKeys,
  pushSubscriptionRepository,
  toPushSubscriptionDto,
} from '@/repositories/push-subscription.repository';
import type {
  PushQuietHours,
  PushSubscribeInput,
  PushSubscriptionDto,
  PushUpdateSubscriptionInput,
  SendPushInput,
  SendPushResult,
} from '@/types/push';

const EMAIL_PATTERN = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const SECRET_PATTERN = /(Bearer\s+[A-Za-z0-9._-]+|sk-[A-Za-z0-9_-]{12,}|AIza[0-9A-Za-z_-]{20,})/gi;

/**
 * Ensures push notification payloads never leak visitor emails, message bodies, or tokens
 * onto OS lock screens.
 */
export function sanitizePushPayload(input: {
  title: string;
  body: string;
  url: string;
  tag?: string;
  badgeCount?: number;
}): {
  title: string;
  body: string;
  url: string;
  tag: string;
  badgeCount: number | null;
} {
  const cleanTitle = input.title
    .replace(EMAIL_PATTERN, '[redacted]')
    .replace(SECRET_PATTERN, '[redacted]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 72);

  const cleanBody = input.body
    .replace(EMAIL_PATTERN, '[redacted]')
    .replace(SECRET_PATTERN, '[redacted]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140);

  const safeUrl = input.url.startsWith('/admin') ? input.url : ADMIN_ROUTES.DASHBOARD;

  return {
    title: cleanTitle || 'Admin Console Alert',
    body: cleanBody || 'Open Admin Console for details.',
    url: safeUrl,
    tag: (input.tag || 'ag-admin-alert').slice(0, 64),
    badgeCount: typeof input.badgeCount === 'number' ? Math.max(0, input.badgeCount) : null,
  };
}

/**
 * Pure quiet-hours evaluator supporting overnight windows (e.g. 22:00 -> 08:00).
 */
export function isWithinQuietHours(quietHours: PushQuietHours, refDate: Date = new Date()): boolean {
  if (!quietHours.enabled) return false;
  let currentHour = refDate.getUTCHours();
  try {
    const formatted = new Intl.DateTimeFormat('en-US', {
      timeZone: quietHours.timezone || 'Asia/Kolkata',
      hour: 'numeric',
      hour12: false,
    }).format(refDate);
    const parsed = Number.parseInt(formatted, 10);
    if (!Number.isNaN(parsed)) {
      currentHour = parsed % 24;
    }
  } catch {
    // Fallback to UTC hour
  }

  const { startHour, endHour } = quietHours;
  if (startHour === endHour) return false;
  if (startHour < endHour) {
    return currentHour >= startHour && currentHour < endHour;
  }
  // Overnight wrap (e.g., 22 -> 8)
  return currentHour >= startHour || currentHour < endHour;
}

export function isWebPushConfigured(): boolean {
  const env = getEnv();
  return Boolean(
    env.NEXT_PUBLIC_VAPID_PUBLIC_KEY.trim() &&
      env.VAPID_PRIVATE_KEY.trim() &&
      env.VAPID_SUBJECT.trim(),
  );
}

let vapidConfiguredForKey: string | null = null;

function ensureVapidConfigured(): boolean {
  if (!isWebPushConfigured()) return false;
  const env = getEnv();
  const composite = `${env.VAPID_SUBJECT}:${env.NEXT_PUBLIC_VAPID_PUBLIC_KEY}`;
  if (vapidConfiguredForKey !== composite) {
    webpush.setVapidDetails(
      env.VAPID_SUBJECT.trim(),
      env.NEXT_PUBLIC_VAPID_PUBLIC_KEY.trim(),
      env.VAPID_PRIVATE_KEY.trim(),
    );
    vapidConfiguredForKey = composite;
  }
  return true;
}

export const pushService = {
  getPublicConfig(): {
    configured: boolean;
    vapidPublicKey: string;
  } {
    const env = getEnv();
    return {
      configured: isWebPushConfigured(),
      vapidPublicKey: env.NEXT_PUBLIC_VAPID_PUBLIC_KEY.trim(),
    };
  },

  async listSubscriptions(): Promise<PushSubscriptionDto[]> {
    const records = await pushSubscriptionRepository.listAll();
    return records.map(toPushSubscriptionDto);
  },

  async subscribe(input: PushSubscribeInput, userAgent: string): Promise<PushSubscriptionDto> {
    const saved = await pushSubscriptionRepository.upsert({
      endpoint: input.endpoint,
      keys: input.keys,
      deviceLabel: input.deviceLabel || 'Admin Browser',
      userAgent,
      preferences: input.preferences,
      quietHours: input.quietHours,
    });
    return toPushSubscriptionDto(saved);
  },

  async updateSubscription(
    id: string,
    patch: PushUpdateSubscriptionInput,
  ): Promise<PushSubscriptionDto> {
    const updated = await pushSubscriptionRepository.update(id, patch);
    if (!updated) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Push subscription not found.', 404);
    }
    return toPushSubscriptionDto(updated);
  },

  async deleteSubscription(id: string): Promise<void> {
    const deleted = await pushSubscriptionRepository.delete(id);
    if (!deleted) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Push subscription not found.', 404);
    }
  },

  async sendPush(input: SendPushInput): Promise<SendPushResult> {
    const result: SendPushResult = {
      attempted: 0,
      delivered: 0,
      removed: 0,
      skippedQuietHours: 0,
      skippedRateLimit: false,
      configured: isWebPushConfigured(),
    };

    if (!ensureVapidConfigured()) {
      return result;
    }

    // Per-event Redis cooldown to prevent alert storms
    if (!input.bypassRateLimit) {
      const cooldown = PUSH_EVENT_COOLDOWN_SECONDS[input.eventType] ?? 60;
      const rateKey = `push:cooldown:${input.eventType}:${input.tag || 'default'}`;
      const acquired = await getRedis()
        .set(rateKey, '1', { nx: true, ex: cooldown })
        .catch(() => 'OK');
      if (acquired !== 'OK') {
        result.skippedRateLimit = true;
        return result;
      }
    }

    const subscriptions = await pushSubscriptionRepository.listAll();
    const targets = subscriptions.filter((sub) => {
      if (input.onlySubscriptionId && sub.id !== input.onlySubscriptionId) return false;
      if (!sub.enabled) return false;
      if (sub.preferences[input.eventType] === false) return false;
      return true;
    });

    if (targets.length === 0) return result;

    const payload = sanitizePushPayload({
      title: input.title,
      body: input.body,
      url: input.url,
      tag: input.tag || `ag-${input.eventType}`,
      badgeCount: input.badgeCount,
    });
    const serialized = JSON.stringify(payload);
    const now = new Date();

    for (const sub of targets) {
      if (!input.bypassQuietHours && isWithinQuietHours(sub.quietHours, now)) {
        result.skippedQuietHours += 1;
        continue;
      }

      const keys = decryptPushKeys(sub.keysEnc);
      if (!keys) {
        await pushSubscriptionRepository.update(sub.id, {
          enabled: false,
          lastFailureAt: now,
          lastError: 'Unable to decrypt push keys. Please re-subscribe this device.',
        });
        continue;
      }

      result.attempted += 1;
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys,
          },
          serialized,
          { TTL: 3600 },
        );
        result.delivered += 1;
        await pushSubscriptionRepository.update(sub.id, {
          failureCount: 0,
          lastSuccessAt: now,
          lastError: null,
        });
      } catch (err) {
        const statusCode =
          typeof err === 'object' && err !== null && 'statusCode' in err
            ? Number((err as { statusCode?: number }).statusCode)
            : 0;

        if (statusCode === 404 || statusCode === 410) {
          // Subscription expired or revoked by browser -> auto-delete
          await pushSubscriptionRepository.delete(sub.id).catch(() => false);
          result.removed += 1;
        } else {
          const nextFailures = sub.failureCount + 1;
          const cleanErr = sanitizeErrorMessage(
            err instanceof Error ? err.message : 'Push delivery failed',
          ).slice(0, 240);
          await pushSubscriptionRepository.update(sub.id, {
            failureCount: nextFailures,
            enabled: nextFailures < PUSH_MAX_CONSECUTIVE_FAILURES,
            lastFailureAt: now,
            lastError: cleanErr,
          });
          logger.warn('Web push delivery failed', {
            subscriptionId: sub.id,
            statusCode,
            failureCount: nextFailures,
          });
        }
      }
    }

    return result;
  },

  async sendTestPush(subscriptionId?: string): Promise<SendPushResult> {
    if (!isWebPushConfigured()) {
      throw new AppError(
        ERROR_CODES.CONFIG_MISSING,
        'Web Push VAPID keys are not configured. Run `npx tsx scripts/generate-vapid-keys.ts` and set env vars.',
        400,
      );
    }
    return this.sendPush({
      eventType: 'test_notification',
      title: 'Admin Push Verified',
      body: 'Your device is subscribed to private Admin Console alerts.',
      url: ADMIN_ROUTES.SETTINGS,
      tag: 'ag-push-test',
      bypassRateLimit: true,
      bypassQuietHours: true,
      onlySubscriptionId: subscriptionId,
    });
  },

  /**
   * Maps an internal admin notification record to a privacy-safe Web Push alert.
   */
  async dispatchFromAdminNotification(input: {
    type: string;
    severity: string;
    title: string;
    href?: string;
  }): Promise<void> {
    if (!isWebPushConfigured()) return;

    let eventType: PushEventType = 'daily_cron_summary';
    let genericTitle = 'Admin Update';
    let genericBody = 'Open Admin Console to review the latest status.';
    let url = input.href && input.href.startsWith('/admin') ? input.href : ADMIN_ROUTES.DASHBOARD;

    const lower = input.title.toLowerCase();
    if (lower.includes('token') || lower.includes('reconnect')) {
      eventType = 'token_expiring';
      genericTitle = 'Connection Needs Attention';
      genericBody = 'An OAuth token is expiring or requires reconnect.';
      url = ADMIN_ROUTES.CONNECTIONS;
    } else if (lower.includes('celebration')) {
      eventType = 'celebration_needs_review';
      genericTitle = 'Celebration Date Needs Review';
      genericBody = 'A variable festival date requires confirmation before posting.';
      url = ADMIN_ROUTES.CALENDAR_CELEBRATIONS;
    } else if (lower.includes('image')) {
      eventType = 'post_missing_image';
      genericTitle = 'Upcoming Post Needs Image';
      genericBody = 'A scheduled LinkedIn post is missing its attached visual.';
      url = ADMIN_ROUTES.LINKEDIN_IMAGES;
    } else if (lower.includes('blocked') || lower.includes('failed')) {
      eventType = 'linkedin_failed_or_blocked';
      genericTitle = 'Scheduled Post Attention Needed';
      genericBody = 'A scheduled LinkedIn post was blocked or failed to publish.';
      url = ADMIN_ROUTES.LINKEDIN;
    } else if (lower.includes('review') || lower.includes('draft')) {
      eventType = 'linkedin_review';
      genericTitle = 'LinkedIn Review Queue Updated';
      genericBody = 'New auto-drafted LinkedIn posts are waiting for approval.';
      url = ADMIN_ROUTES.LINKEDIN_REVIEW;
    } else {
      return; // Only dispatch high-signal push events
    }

    await this.sendPush({
      eventType,
      title: genericTitle,
      body: genericBody,
      url,
      tag: `ag-${eventType}`,
    }).catch(() => undefined);
  },
};
