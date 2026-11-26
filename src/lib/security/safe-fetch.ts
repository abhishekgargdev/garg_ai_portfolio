import { ERROR_CODES } from '@/constants/errors';
import { AppError } from '@/lib/errors';
import {
  assertSafePublicUrl,
  isPrivateOrReservedIp,
  type DnsLookupLike,
  type FetchLike,
} from '@/lib/ai/news/ssrf';

export { assertSafePublicUrl, isPrivateOrReservedIp };

export interface SafeServerFetchOptions {
  headers?: Record<string, string>;
  timeoutMs?: number;
  maxRedirects?: number;
  maxBytes?: number;
  requireHttps?: boolean;
  allowedContentTypes?: string[];
  fetchImpl?: FetchLike;
  dnsLookup?: DnsLookupLike;
  skipDns?: boolean;
}

export interface SafeServerFetchResult {
  finalUrl: string;
  status: number;
  contentType: string;
  headers: Headers;
  buffer: Uint8Array;
}

const DEFAULT_TIMEOUT_MS = 8_000;
const DEFAULT_MAX_REDIRECTS = 3;
const DEFAULT_MAX_BYTES = 1_500_000; // 1.5 MB

async function readResponseBytesCapped(response: Response, maxBytes: number): Promise<Uint8Array> {
  const declaredLength = Number(response.headers.get('content-length') ?? '0');
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    throw new AppError(
      ERROR_CODES.VALIDATION_ERROR,
      `Remote response exceeds maximum allowed size of ${Math.round(maxBytes / 1024)} KB.`,
      413,
    );
  }

  if (!response.body) {
    const ab = await response.arrayBuffer();
    if (ab.byteLength > maxBytes) {
      return new Uint8Array(ab.slice(0, maxBytes));
    }
    return new Uint8Array(ab);
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (total < maxBytes) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      const remaining = maxBytes - total;
      if (value.byteLength <= remaining) {
        chunks.push(value);
        total += value.byteLength;
      } else {
        chunks.push(value.subarray(0, remaining));
        total += remaining;
        break;
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }

  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}

/**
 * Performs a hardened server-side GET fetch against a user- or feed-supplied external URL:
 * - Validates protocol, hostname, numeric IP tricks, and DNS-resolved IPv4/IPv6 addresses
 * - Disables automatic redirects and re-validates every redirect target (up to maxRedirects)
 * - Enforces an AbortController timeout and a strict maximum response byte cap
 */
export async function safeServerFetch(
  rawUrl: string,
  options?: SafeServerFetchOptions,
): Promise<SafeServerFetchResult> {
  const fetchImpl = options?.fetchImpl ?? fetch;
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxRedirects = options?.maxRedirects ?? DEFAULT_MAX_REDIRECTS;
  const maxBytes = options?.maxBytes ?? DEFAULT_MAX_BYTES;
  const requireHttps = options?.requireHttps ?? false;

  let currentUrl = rawUrl.trim();
  const initialCheck = await assertSafePublicUrl(currentUrl, {
    dnsLookup: options?.dnsLookup,
    skipDns: options?.skipDns,
  });
  if (!initialCheck.safe || !initialCheck.url) {
    throw new AppError(
      ERROR_CODES.VALIDATION_ERROR,
      initialCheck.reason || 'External URL is not permitted.',
      400,
    );
  }
  if (requireHttps && initialCheck.url.protocol !== 'https:') {
    throw new AppError(ERROR_CODES.VALIDATION_ERROR, 'Only HTTPS URLs are permitted.', 400);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    for (let hop = 0; hop <= maxRedirects; hop += 1) {
      const res = await fetchImpl(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        cache: 'no-store',
        headers: options?.headers,
      });

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        if (!location || hop === maxRedirects) {
          throw new AppError(
            ERROR_CODES.VALIDATION_ERROR,
            'External URL exceeded redirect limit or returned an invalid redirect.',
            400,
          );
        }
        const nextUrl = new URL(location, currentUrl).toString();
        const nextCheck = await assertSafePublicUrl(nextUrl, {
          dnsLookup: options?.dnsLookup,
          skipDns: options?.skipDns,
        });
        if (!nextCheck.safe || !nextCheck.url) {
          throw new AppError(
            ERROR_CODES.VALIDATION_ERROR,
            nextCheck.reason || 'Redirect destination is not permitted.',
            400,
          );
        }
        if (requireHttps && nextCheck.url.protocol !== 'https:') {
          throw new AppError(
            ERROR_CODES.VALIDATION_ERROR,
            'Redirect to a non-HTTPS URL is not permitted.',
            400,
          );
        }
        currentUrl = nextUrl;
        continue;
      }

      if (!res.ok) {
        throw new AppError(
          ERROR_CODES.INTERNAL_ERROR,
          `Remote server responded with HTTP ${res.status}.`,
          502,
        );
      }

      const contentType = (res.headers.get('content-type') ?? '').toLowerCase();
      if (
        options?.allowedContentTypes &&
        options.allowedContentTypes.length > 0 &&
        !options.allowedContentTypes.some((prefix) => contentType.startsWith(prefix.toLowerCase()))
      ) {
        throw new AppError(
          ERROR_CODES.VALIDATION_ERROR,
          `Unexpected remote content type: ${contentType || 'unknown'}.`,
          400,
        );
      }

      const buffer = await readResponseBytesCapped(res, maxBytes);
      return {
        finalUrl: currentUrl,
        status: res.status,
        contentType,
        headers: res.headers,
        buffer,
      };
    }

    throw new AppError(ERROR_CODES.VALIDATION_ERROR, 'Too many redirects.', 400);
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(
      ERROR_CODES.INTERNAL_ERROR,
      'Could not complete external network request.',
      502,
    );
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Convenience helper to fetch external text/XML/HTML safely with UTF-8 decoding.
 */
export async function safeServerFetchText(
  rawUrl: string,
  options?: SafeServerFetchOptions,
): Promise<{ finalUrl: string; status: number; contentType: string; text: string }> {
  const result = await safeServerFetch(rawUrl, options);
  return {
    finalUrl: result.finalUrl,
    status: result.status,
    contentType: result.contentType,
    text: new TextDecoder('utf-8', { fatal: false }).decode(result.buffer),
  };
}
