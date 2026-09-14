import { CACHE_KEYS, CACHE_TTL } from '@/constants/cache';
import { buildCloudinaryDownloadUrl, isCloudinaryUrl } from '@/lib/cloudinary-url';
import { getOrSet } from '@/lib/cache';
import { isDatabaseConfigured } from '@/lib/db';
import { AppError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { sanitizeUrl } from '@/lib/utils';
import { profileSchema } from '@/lib/validators/profile';
import { DEFAULT_PROFILE_DATA } from '@/models/profile.model';
import { profileRepository } from '@/repositories/profile.repository';
import { extractReferrerHost, isBotUserAgent } from '@/services/tracking.service';
import type { ProfileData } from '@/types/profile';

/**
 * Validates and resolves a safe external/local resume download URL.
 * Rejects unverified TODO-VERIFY placeholders and unsafe schemes (javascript:, data:).
 */
export function resolveSafeResumeUrl(rawUrl: string | undefined, enabled: boolean): string | null {
  if (!enabled || !rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.startsWith('TODO-VERIFY')) return null;

  const safe = sanitizeUrl(trimmed);
  if (!safe) return null;
  if (!safe.startsWith('https://') && !safe.startsWith('/')) return null;

  return isCloudinaryUrl(safe) ? buildCloudinaryDownloadUrl(safe) : safe;
}

function toProfileDto(raw: Partial<ProfileData> | null | undefined): ProfileData {
  const merged = {
    ...DEFAULT_PROFILE_DATA,
    ...(raw ?? {}),
    profileImage: {
      ...DEFAULT_PROFILE_DATA.profileImage,
      ...(raw?.profileImage ?? {}),
    },
    resume: {
      ...DEFAULT_PROFILE_DATA.resume,
      ...(raw?.resume ?? {}),
    },
    availability: {
      ...DEFAULT_PROFILE_DATA.availability,
      ...(raw?.availability ?? {}),
    },
    ctaPrimary: {
      ...DEFAULT_PROFILE_DATA.ctaPrimary,
      ...(raw?.ctaPrimary ?? {}),
    },
    ctaSecondary: {
      ...DEFAULT_PROFILE_DATA.ctaSecondary,
      ...(raw?.ctaSecondary ?? {}),
    },
  };

  const parsed = profileSchema.safeParse(merged);
  return parsed.success ? parsed.data : DEFAULT_PROFILE_DATA;
}

export const profileService = {
  /**
   * Returns the single-document public Profile payload, cached in Redis (60s TTL).
   * Falls back cleanly to sample profile data if MongoDB is not configured yet.
   */
  async getPublicProfile(): Promise<{ profile: ProfileData; cached: boolean }> {
    const result = await getOrSet<ProfileData>(
      CACHE_KEYS.publicProfile(),
      CACHE_TTL.PUBLIC_PROFILE_SECONDS,
      async () => {
        if (!isDatabaseConfigured()) {
          return DEFAULT_PROFILE_DATA;
        }
        try {
          const doc = await profileRepository.getOrCreate();
          return toProfileDto(doc);
        } catch (err) {
          logger.warn('Falling back to sample profile because MongoDB query failed', {
            error: err,
          });
          return DEFAULT_PROFILE_DATA;
        }
      },
      [CACHE_KEYS.publicProfile()],
    );

    return { profile: result.value, cached: result.cached };
  },

  /**
   * Resolves the downloadable resume URL and records a privacy-first download event.
   */
  async prepareResumeDownload(opts: {
    userAgent: string | null;
    referrer: string | null;
    source?: string;
  }): Promise<{ downloadUrl: string; tracked: boolean }> {
    const { profile } = await this.getPublicProfile();

    if (!profile.resume.enabled) {
      throw AppError.notFound('Resume download is currently disabled.');
    }

    const downloadUrl = resolveSafeResumeUrl(profile.resume.url, profile.resume.enabled);
    if (!downloadUrl) {
      throw AppError.notFound(
        'Resume PDF has not been uploaded yet. Upload your resume in Admin Profile settings.',
      );
    }

    let tracked = false;
    if (!isBotUserAgent(opts.userAgent) && isDatabaseConfigured()) {
      try {
        await profileRepository.recordResumeDownload({
          referrerHost: extractReferrerHost(opts.referrer ?? undefined),
          source: opts.source ?? 'hero',
        });
        tracked = true;
      } catch (err) {
        logger.warn('Failed to record resume download analytics event', { error: err });
      }
    }

    return { downloadUrl, tracked };
  },
};
