import { SignJWT, jwtVerify } from 'jose';
import { CACHE_KEYS, CACHE_TTL } from '@/constants/cache';
import { PUBLIC_ROUTES } from '@/constants/routes';
import { getJwtSecretBytes } from '@/lib/auth-edge';
import { getRedis } from '@/lib/redis';
import { logger } from '@/lib/logger';

export interface PreviewTokenPayload {
  purpose: 'section-preview';
  section: string;
  draftId: string;
  adminEmail: string;
}

const globalPreviewStore = globalThis as unknown as {
  __agPreviewDrafts?: Map<string, { data: Record<string, unknown>; expiresAt: number }>;
};

function getMemoryStore(): Map<string, { data: Record<string, unknown>; expiresAt: number }> {
  if (!globalPreviewStore.__agPreviewDrafts) {
    globalPreviewStore.__agPreviewDrafts = new Map();
  }
  return globalPreviewStore.__agPreviewDrafts;
}

/**
 * Signs a short-lived (15 min) HS256 JWT bound to a specific section and draft ID.
 */
export async function signPreviewToken(input: {
  section: string;
  draftId: string;
  adminEmail: string;
}): Promise<string> {
  return new SignJWT({
    purpose: 'section-preview',
    section: input.section.toLowerCase(),
    draftId: input.draftId,
    adminEmail: input.adminEmail,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${CACHE_TTL.PREVIEW_DRAFT_SECONDS}s`)
    .sign(getJwtSecretBytes());
}

/**
 * Verifies a preview token and ensures it matches the requested section.
 */
export async function verifyPreviewToken(
  token: string,
  expectedSection: string,
): Promise<PreviewTokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecretBytes(), {
      algorithms: ['HS256'],
    });
    if (
      payload.purpose !== 'section-preview' ||
      typeof payload.section !== 'string' ||
      typeof payload.draftId !== 'string' ||
      typeof payload.adminEmail !== 'string'
    ) {
      return null;
    }
    if (payload.section.toLowerCase() !== expectedSection.toLowerCase()) {
      return null;
    }
    return {
      purpose: 'section-preview',
      section: payload.section,
      draftId: payload.draftId,
      adminEmail: payload.adminEmail,
    };
  } catch {
    return null;
  }
}

/**
 * Stores an unsaved admin draft snapshot in Redis (with memory fallback) and returns a signed preview URL.
 */
export async function createSignedPreview(input: {
  section: string;
  draft: Record<string, unknown>;
  adminEmail: string;
}): Promise<{ token: string; url: string; expiresInSeconds: number }> {
  const draftId = globalThis.crypto.randomUUID();
  const cacheKey = CACHE_KEYS.previewDraft(draftId);

  try {
    const redis = getRedis();
    await redis.set(cacheKey, input.draft, { ex: CACHE_TTL.PREVIEW_DRAFT_SECONDS });
  } catch (err) {
    logger.warn('Redis preview draft write failed, using memory fallback', { err });
  }

  // Always keep a process-local copy for instant same-instance fallback when Redis is unconfigured
  const store = getMemoryStore();
  const now = Date.now();
  store.set(draftId, {
    data: input.draft,
    expiresAt: now + CACHE_TTL.PREVIEW_DRAFT_SECONDS * 1000,
  });
  for (const [key, entry] of store.entries()) {
    if (entry.expiresAt < now) store.delete(key);
  }

  const token = await signPreviewToken({
    section: input.section,
    draftId,
    adminEmail: input.adminEmail,
  });

  return {
    token,
    url: PUBLIC_ROUTES.PREVIEW(input.section, token),
    expiresInSeconds: CACHE_TTL.PREVIEW_DRAFT_SECONDS,
  };
}

/**
 * Loads a previously saved preview draft by ID if it has not expired.
 */
export async function loadPreviewDraft(draftId: string): Promise<Record<string, unknown> | null> {
  try {
    const redis = getRedis();
    const cached = await redis.get<Record<string, unknown>>(CACHE_KEYS.previewDraft(draftId));
    if (cached && typeof cached === 'object') {
      return cached;
    }
  } catch (err) {
    logger.warn('Redis preview draft read failed, checking memory fallback', { err });
  }

  const entry = getMemoryStore().get(draftId);
  if (!entry || entry.expiresAt < Date.now()) {
    return null;
  }
  return entry.data;
}
