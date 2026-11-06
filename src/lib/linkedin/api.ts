import { getEnv } from '@/config/env';
import { ERROR_CODES } from '@/constants/errors';
import { LINKEDIN_OAUTH_SCOPES } from '@/constants/linkedin';
import { AppError } from '@/lib/errors';
import { safeServerFetch } from '@/lib/security/safe-fetch';

const LINKEDIN_AUTH_ENDPOINT = 'https://www.linkedin.com/oauth/v2/authorization';
const LINKEDIN_TOKEN_ENDPOINT = 'https://www.linkedin.com/oauth/v2/accessToken';
const LINKEDIN_USERINFO_ENDPOINT = 'https://api.linkedin.com/v2/userinfo';
const LINKEDIN_POSTS_ENDPOINT = 'https://api.linkedin.com/rest/posts';
const LINKEDIN_IMAGES_BASE_ENDPOINT = 'https://api.linkedin.com/rest/images';
const LINKEDIN_IMAGES_ENDPOINT = 'https://api.linkedin.com/rest/images?action=initializeUpload';

export function isLinkedinOAuthConfigured(): boolean {
  const { LINKEDIN_CLIENT_ID, LINKEDIN_CLIENT_SECRET } = getEnv();
  return Boolean(LINKEDIN_CLIENT_ID && LINKEDIN_CLIENT_SECRET);
}

/**
 * Builds the 3-legged LinkedIn OAuth 2.0 authorization URL.
 */
export function buildLinkedinAuthUrl(state: string, redirectUri: string): string {
  const { LINKEDIN_CLIENT_ID } = getEnv();
  if (!LINKEDIN_CLIENT_ID) {
    throw new AppError(
      ERROR_CODES.CONFIG_MISSING,
      'LINKEDIN_CLIENT_ID is not configured in server environment variables.',
      503,
    );
  }

  const params = new URLSearchParams({
    response_type: 'code',
    client_id: LINKEDIN_CLIENT_ID,
    redirect_uri: redirectUri,
    state,
    scope: LINKEDIN_OAUTH_SCOPES.join(' '),
  });

  return `${LINKEDIN_AUTH_ENDPOINT}?${params.toString()}`;
}

export interface LinkedinTokenExchangeResult {
  accessToken: string;
  expiresIn: number;
  refreshToken: string | null;
  refreshTokenExpiresIn: number | null;
  scopes: string[];
}

export async function exchangeLinkedinAuthCode(
  code: string,
  redirectUri: string,
): Promise<LinkedinTokenExchangeResult> {
  const { LINKEDIN_CLIENT_ID, LINKEDIN_CLIENT_SECRET } = getEnv();
  if (!LINKEDIN_CLIENT_ID || !LINKEDIN_CLIENT_SECRET) {
    throw new AppError(
      ERROR_CODES.CONFIG_MISSING,
      'LinkedIn OAuth client credentials are not configured.',
      503,
    );
  }

  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri,
    client_id: LINKEDIN_CLIENT_ID,
    client_secret: LINKEDIN_CLIENT_SECRET,
  });

  const res = await fetch(LINKEDIN_TOKEN_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });

  const json = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    expires_in?: number;
    refresh_token?: string;
    refresh_token_expires_in?: number;
    scope?: string;
    error_description?: string;
    error?: string;
  };

  if (!res.ok || !json.access_token) {
    throw new AppError(
      ERROR_CODES.UNAUTHORIZED,
      json.error_description || json.error || 'LinkedIn OAuth token exchange failed.',
      res.status >= 400 ? res.status : 502,
    );
  }

  return {
    accessToken: json.access_token,
    expiresIn: typeof json.expires_in === 'number' ? json.expires_in : 60 * 24 * 60 * 60,
    refreshToken: typeof json.refresh_token === 'string' && json.refresh_token ? json.refresh_token : null,
    refreshTokenExpiresIn:
      typeof json.refresh_token_expires_in === 'number' ? json.refresh_token_expires_in : null,
    scopes: json.scope ? json.scope.split(/[\s,]+/).filter(Boolean) : [...LINKEDIN_OAUTH_SCOPES],
  };
}

export interface LinkedinMemberProfile {
  memberUrn: string;
  sub: string;
  name: string;
  email: string;
  picture: string;
}

export async function fetchLinkedinUserInfo(accessToken: string): Promise<LinkedinMemberProfile> {
  const res = await fetch(LINKEDIN_USERINFO_ENDPOINT, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  const json = (await res.json().catch(() => ({}))) as {
    sub?: string;
    name?: string;
    given_name?: string;
    family_name?: string;
    email?: string;
    picture?: string;
    message?: string;
  };

  if (!res.ok || !json.sub) {
    throw new AppError(
      ERROR_CODES.UNAUTHORIZED,
      json.message || 'Unable to load LinkedIn member profile via /v2/userinfo.',
      res.status === 401 ? 401 : 502,
    );
  }

  const fullName =
    json.name || [json.given_name, json.family_name].filter(Boolean).join(' ') || 'LinkedIn Member';

  return {
    memberUrn: `urn:li:person:${json.sub}`,
    sub: json.sub,
    name: fullName,
    email: typeof json.email === 'string' ? json.email.toLowerCase() : '',
    picture: json.picture || '',
  };
}

function mapLinkedinApiError(status: number, bodyText: string): AppError {
  if (status === 401) {
    return new AppError(
      ERROR_CODES.UNAUTHORIZED,
      'LinkedIn access token has expired or been revoked. Please reconnect LinkedIn.',
      401,
    );
  }
  if (status === 403) {
    return new AppError(
      ERROR_CODES.FORBIDDEN,
      'LinkedIn rejected the request (403). Verify that your app has the "Share on LinkedIn" (w_member_social) product approved.',
      403,
    );
  }
  if (status === 422) {
    return new AppError(
      ERROR_CODES.VALIDATION_ERROR,
      `LinkedIn rejected the post payload (422): ${bodyText.slice(0, 240)}`,
      422,
    );
  }
  if (status === 429) {
    return new AppError(
      ERROR_CODES.RATE_LIMITED,
      'LinkedIn API rate limit reached. Please retry later or use Copy to Clipboard.',
      429,
    );
  }
  return new AppError(
    ERROR_CODES.INTERNAL_ERROR,
    `LinkedIn Posts API returned ${status}: ${bodyText.slice(0, 220) || 'Unknown error'}`,
    502,
  );
}

async function uploadImageToLinkedin(
  accessToken: string,
  authorUrn: string,
  mediaUrl: string,
  apiVersion: string,
): Promise<string> {
  const imageResult = await safeServerFetch(mediaUrl, {
    requireHttps: true,
    timeoutMs: 10_000,
    maxRedirects: 3,
    maxBytes: 10 * 1024 * 1024,
    allowedContentTypes: ['image/'],
  });

  const initRes = await fetch(LINKEDIN_IMAGES_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      'Linkedin-Version': apiVersion,
      'X-Restli-Protocol-Version': '2.0.0',
    },
    body: JSON.stringify({
      initializeUploadRequest: { owner: authorUrn },
    }),
  });

  if (!initRes.ok) {
    throw mapLinkedinApiError(initRes.status, await initRes.text());
  }

  const initJson = (await initRes.json()) as {
    value?: { uploadUrl?: string; image?: string };
  };
  const uploadUrl = initJson.value?.uploadUrl;
  const imageUrn = initJson.value?.image;
  if (!uploadUrl || !imageUrn) {
    throw new AppError(ERROR_CODES.UPLOAD_ERROR, 'LinkedIn image upload initialization failed.', 502);
  }

  const binary = imageResult.buffer.buffer.slice(
    imageResult.buffer.byteOffset,
    imageResult.buffer.byteOffset + imageResult.buffer.byteLength,
  ) as ArrayBuffer;

  const uploadRes = await fetch(uploadUrl, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': imageResult.contentType || 'application/octet-stream',
    },
    body: binary,
  });

  if (!uploadRes.ok) {
    throw mapLinkedinApiError(uploadRes.status, await uploadRes.text());
  }

  return imageUrn;
}

async function pollLinkedinImageUntilAvailable(
  accessToken: string,
  imageUrn: string,
  apiVersion: string,
  maxAttempts = 8,
  intervalMs = 1200,
): Promise<void> {
  const statusUrl = `${LINKEDIN_IMAGES_BASE_ENDPOINT}/${encodeURIComponent(imageUrn)}`;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    try {
      const res = await fetch(statusUrl, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Linkedin-Version': apiVersion,
          'X-Restli-Protocol-Version': '2.0.0',
        },
        cache: 'no-store',
      });
      if (res.ok) {
        const json = (await res.json().catch(() => ({}))) as { status?: string };
        const status = (json.status ?? '').toUpperCase();
        if (status === 'AVAILABLE') {
          return;
        }
        if (status === 'PROCESSING_FAILED' || status === 'DELETED') {
          throw new AppError(
            ERROR_CODES.UPLOAD_ERROR,
            `LinkedIn image processing failed with status ${status}.`,
            502,
          );
        }
      }
    } catch (err) {
      if (err instanceof AppError) throw err;
    }

    if (attempt < maxAttempts - 1) {
      await new Promise((resolve) => setTimeout(resolve, intervalMs));
    }
  }
}

/**
 * Fetches an image server-side (SSRF-safe), initializes a LinkedIn Image upload,
 * PUTs the binary asset, polls LinkedIn until status === AVAILABLE, and returns the image URN.
 */
export async function uploadImageAssetToLinkedin(params: {
  accessToken: string;
  authorUrn: string;
  mediaUrl: string;
  apiVersion?: string;
}): Promise<string> {
  const apiVersion = params.apiVersion || getEnv().LINKEDIN_API_VERSION || '202502';
  const imageUrn = await uploadImageToLinkedin(
    params.accessToken,
    params.authorUrn,
    params.mediaUrl,
    apiVersion,
  );
  await pollLinkedinImageUntilAvailable(params.accessToken, imageUrn, apiVersion);
  return imageUrn;
}

export interface PublishLinkedinPostParams {
  accessToken: string;
  authorUrn: string;
  commentary: string;
  linkUrl?: string;
  linkTitle?: string;
  linkDescription?: string;
  mediaUrl?: string;
  mediaAlt?: string;
  imageUrn?: string;
}

export interface PublishLinkedinPostResult {
  postUrn: string;
  postedUrl: string;
  imageUrn?: string;
}

/**
 * Formats a LinkedIn post body with up to 5 deduplicated hashtags appended cleanly.
 */
export function formatLinkedinPostText(body: string, hashtags: string[] = []): string {
  const trimmed = body.trim();
  const cleanTags = Array.from(
    new Set(
      hashtags
        .map((tag) => {
          const clean = tag.replace(/^#+/, '').replace(/[^a-zA-Z0-9_]/g, '').trim();
          return clean ? `#${clean}` : '';
        })
        .filter(Boolean),
    ),
  ).slice(0, 5);

  if (cleanTags.length === 0) return trimmed;
  const tagLine = cleanTags.join(' ');
  if (trimmed.includes(tagLine)) return trimmed;
  return trimmed ? `${trimmed}\n\n${tagLine}` : tagLine;
}

/**
 * Publishes a text, link (article), or image post via the LinkedIn REST Posts API.
 */
export async function publishLinkedinPost(
  params: PublishLinkedinPostParams,
): Promise<PublishLinkedinPostResult> {
  const apiVersion = getEnv().LINKEDIN_API_VERSION || '202502';

  const payload: Record<string, unknown> = {
    author: params.authorUrn,
    commentary: params.commentary,
    visibility: 'PUBLIC',
    distribution: {
      feedDistribution: 'MAIN_FEED',
      targetEntities: [],
      thirdPartyDistributionChannels: [],
    },
    lifecycleState: 'PUBLISHED',
    isReshareDisabledByAuthor: false,
  };

  let attachedImageUrn = params.imageUrn;
  if (!attachedImageUrn && params.mediaUrl) {
    attachedImageUrn = await uploadImageAssetToLinkedin({
      accessToken: params.accessToken,
      authorUrn: params.authorUrn,
      mediaUrl: params.mediaUrl,
      apiVersion,
    });
  }

  if (attachedImageUrn) {
    payload.content = {
      media: {
        id: attachedImageUrn,
        altText: params.mediaAlt || 'Post visual',
      },
    };
  } else if (params.linkUrl) {
    payload.content = {
      article: {
        source: params.linkUrl,
        title: params.linkTitle || 'Read more',
        description: params.linkDescription || '',
      },
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  let res: Response;
  try {
    res = await fetch(LINKEDIN_POSTS_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        'Content-Type': 'application/json',
        'Linkedin-Version': apiVersion,
        'X-Restli-Protocol-Version': '2.0.0',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new AppError(
        ERROR_CODES.INTERNAL_ERROR,
        'LinkedIn Posts API request timed out with unknown outcome.',
        504,
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    throw mapLinkedinApiError(res.status, await res.text());
  }

  const postUrn = res.headers.get('x-restli-id') || `urn:li:share:${Date.now()}`;
  const postedUrl = `https://www.linkedin.com/feed/update/${encodeURIComponent(postUrn)}/`;
  return { postUrn, postedUrl, imageUrn: attachedImageUrn };
}

export interface RecentLinkedinPostItem {
  urn: string;
  commentary: string;
  postedUrl: string;
  createdAtMs: number;
}

/**
 * Fetches recent posts authored by `authorUrn` so the scheduler can verify whether a timed-out
 * publish request actually succeeded on LinkedIn before retrying (preventing duplicate posts).
 */
export async function listRecentLinkedinPosts(params: {
  accessToken: string;
  authorUrn: string;
  count?: number;
}): Promise<RecentLinkedinPostItem[]> {
  const apiVersion = getEnv().LINKEDIN_API_VERSION || '202502';
  const count = Math.min(20, Math.max(1, params.count ?? 5));
  const url = `${LINKEDIN_POSTS_ENDPOINT}?author=${encodeURIComponent(params.authorUrn)}&q=author&count=${count}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8_000);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        'Linkedin-Version': apiVersion,
        'X-Restli-Protocol-Version': '2.0.0',
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      return [];
    }
    const json = (await res.json().catch(() => ({}))) as {
      elements?: Array<{
        id?: string;
        commentary?: string;
        createdAt?: number;
      }>;
    };
    const elements = Array.isArray(json.elements) ? json.elements : [];
    return elements
      .filter((el): el is { id: string; commentary?: string; createdAt?: number } => Boolean(el.id))
      .map((el) => ({
        urn: el.id,
        commentary: typeof el.commentary === 'string' ? el.commentary : '',
        postedUrl: `https://www.linkedin.com/feed/update/${encodeURIComponent(el.id)}/`,
        createdAtMs: typeof el.createdAt === 'number' ? el.createdAt : 0,
      }));
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Attempts to delete a published post via the LinkedIn REST Posts API (used by the "Undo" button).
 * Returns `{ deleted: true }` when LinkedIn permits deletion or `{ deleted: false, reason }` if scopes disallow it.
 */
export async function deleteLinkedinPost(params: {
  accessToken: string;
  postUrn: string;
}): Promise<{ deleted: boolean; reason?: string }> {
  const apiVersion = getEnv().LINKEDIN_API_VERSION || '202502';
  const url = `${LINKEDIN_POSTS_ENDPOINT}/${encodeURIComponent(params.postUrn)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetch(url, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        'Linkedin-Version': apiVersion,
        'X-Restli-Protocol-Version': '2.0.0',
      },
      signal: controller.signal,
    });
    if (res.ok || res.status === 204 || res.status === 404) {
      return { deleted: true };
    }
    const body = await res.text().catch(() => '');
    return {
      deleted: false,
      reason: `LinkedIn API returned ${res.status}${body ? `: ${body.slice(0, 140)}` : ''}. Delete manually on LinkedIn.`,
    };
  } catch (err) {
    return {
      deleted: false,
      reason: err instanceof Error ? err.message : 'Unable to reach LinkedIn delete endpoint.',
    };
  } finally {
    clearTimeout(timer);
  }
}
