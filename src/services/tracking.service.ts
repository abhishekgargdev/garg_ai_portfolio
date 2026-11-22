import { isDatabaseConfigured } from '@/lib/db';
import { logger } from '@/lib/logger';
import { trackingRepository } from '@/repositories/tracking.repository';
import type { TrackPageViewInput } from '@/lib/validators/tracking';

const BOT_USER_AGENT_PATTERN =
  /bot|crawler|spider|slurp|bingpreview|facebookexternalhit|whatsapp|telegrambot|discordbot|linkedinbot|headlesschrome|phantomjs|lighthouse|pagespeed|curl|wget|python-requests|axios|node-fetch|postman|insomnia|uptime|monitor/i;

/**
 * Identifies automated crawlers, preview scrapers, and CLI agents so analytics stay clean.
 */
export function isBotUserAgent(userAgent: string | null | undefined): boolean {
  if (!userAgent || userAgent.trim().length < 8) return true;
  return BOT_USER_AGENT_PATTERN.test(userAgent);
}

/**
 * Extracts only the hostname from a referrer URL (dropping paths and query tokens)
 * to avoid persisting sensitive referral URLs.
 */
export function extractReferrerHost(rawReferrer?: string): string | null {
  if (!rawReferrer || rawReferrer.trim().length === 0) return null;
  try {
    const parsed = new URL(rawReferrer.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.hostname.toLowerCase().slice(0, 120);
  } catch {
    return null;
  }
}

export const trackingService = {
  async recordPageView(
    input: TrackPageViewInput,
    userAgent: string | null,
    context?: { ipHash?: string; country?: string | null },
  ): Promise<{ recorded: boolean; ignoredReason?: 'bot' | 'unconfigured' }> {
    if (isBotUserAgent(userAgent)) {
      return { recorded: false, ignoredReason: 'bot' };
    }

    if (!isDatabaseConfigured()) {
      return { recorded: false, ignoredReason: 'unconfigured' };
    }

    const cleanPath = input.path.split('?')[0].split('#')[0].slice(0, 300) || '/';
    const referrerHost = extractReferrerHost(input.referrer);
    const country = (context?.country || 'Unknown').trim().toUpperCase().slice(0, 64) || 'Unknown';
    const ipHash = (context?.ipHash || 'anon').slice(0, 64);

    try {
      await trackingRepository.createTrackEvent({
        eventType: input.eventType ?? 'page_view',
        path: cleanPath,
        referrerHost,
        country,
        deviceType: input.deviceType,
        ipHash,
        meta: input.meta ?? {},
      });
      if ((input.eventType ?? 'page_view') === 'page_view') {
        await trackingRepository.createPageView({
          path: cleanPath,
          referrerHost,
          deviceType: input.deviceType,
        });
      }
      return { recorded: true };
    } catch (err) {
      logger.warn('Failed to persist track event', { path: cleanPath, error: err });
      return { recorded: false };
    }
  },
};
