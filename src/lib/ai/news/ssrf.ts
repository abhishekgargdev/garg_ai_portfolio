import dns from 'node:dns/promises';
import net from 'node:net';
import {
  NEWS_HTTP_TIMEOUT_MS,
  NEWS_MAX_PAGE_BYTES,
  NEWS_MAX_REDIRECTS,
} from '@/constants/news';

export type FetchLike = typeof fetch;
export type DnsLookupLike = (hostname: string) => Promise<string[]>;

export interface SafeUrlResolution {
  ok: boolean;
  finalUrl: string;
  domain: string;
  status: number;
  reason?: string;
}

export interface SafePageHeadResult {
  ok: boolean;
  finalUrl: string;
  domain: string;
  status: number;
  title: string;
  description: string;
  reason?: string;
}

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata.google.internal',
  'metadata',
  '0.0.0.0',
  '::1',
]);

const BLOCKED_HOST_SUFFIXES = [
  '.localhost',
  '.local',
  '.internal',
  '.lan',
  '.home',
  '.corp',
  '.intranet',
];

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const octet = Number(part);
    if (octet < 0 || octet > 255) return null;
    value = (value << 8) | octet;
  }
  return value >>> 0;
}

function isPrivateIpv4(ip: string): boolean {
  const num = ipv4ToInt(ip);
  if (num === null) return true;
  const a = (num >>> 24) & 255;
  const b = (num >>> 16) & 255;

  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 0 && ((num >>> 8) & 255) === 0) return true; // 192.0.0.0/24
  if (a === 192 && b === 0 && ((num >>> 8) & 255) === 2) return true; // 192.0.2.0/24 TEST-NET
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 benchmark
  if (a >= 224) return true; // multicast & reserved
  return false;
}

/**
 * Checks whether an IPv4 or IPv6 address belongs to a loopback, private, link-local,
 * cloud metadata, or otherwise non-public address range.
 */
export function isPrivateOrReservedIp(rawIp: string): boolean {
  const ip = rawIp.trim().replace(/^\[|\]$/g, '').toLowerCase();
  if (!ip) return true;

  const ipType = net.isIP(ip);
  if (ipType === 4) {
    return isPrivateIpv4(ip);
  }
  if (ipType === 6) {
    if (ip === '::' || ip === '::1') return true;
    // Handle IPv4-mapped IPv6 addresses like ::ffff:127.0.0.1 or ::ffff:7f00:1
    const v4Mapped = ip.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/);
    if (v4Mapped?.[1]) {
      return isPrivateIpv4(v4Mapped[1]);
    }
    const v4HexMapped = ip.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
    if (v4HexMapped?.[1] && v4HexMapped[2]) {
      const hi = parseInt(v4HexMapped[1], 16);
      const lo = parseInt(v4HexMapped[2], 16);
      const dotted = `${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`;
      return isPrivateIpv4(dotted);
    }
    // Unique local fc00::/7 (fc.. or fd..), link-local fe80::/10 (fe8..feb), multicast ff00::/8
    if (/^(fc|fd|fe[89ab]|ff)/.test(ip)) return true;
    return false;
  }

  return true;
}

/**
 * Synchronously validates that a URL uses http/https, has no embedded credentials,
 * and does not target localhost, internal hostnames, or private IP literals.
 */
export function isSafePublicNewsUrlSync(rawUrl: string): {
  safe: boolean;
  parsed?: URL;
  reason?: string;
} {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return { safe: false, reason: 'Empty URL' };
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { safe: false, reason: 'Malformed URL' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { safe: false, reason: `Disallowed scheme: ${parsed.protocol}` };
  }

  if (parsed.username || parsed.password) {
    return { safe: false, reason: 'Credentials in URL are not allowed' };
  }

  const host = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!host || BLOCKED_HOSTNAMES.has(host)) {
    return { safe: false, reason: `Blocked internal hostname: ${host}` };
  }

  if (BLOCKED_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix))) {
    return { safe: false, reason: `Blocked internal domain suffix: ${host}` };
  }

  // Reject integer/hex/octal encoded IPv4 tricks (e.g., http://2130706433 or http://0x7f000001)
  if (/^(0x[0-9a-f]+|\d+)$/i.test(host)) {
    return { safe: false, reason: 'Numeric hostname representation blocked' };
  }

  if (net.isIP(host) !== 0) {
    if (isPrivateOrReservedIp(host)) {
      return { safe: false, reason: `Private or reserved IP blocked: ${host}` };
    }
    return { safe: true, parsed };
  }

  if (!host.includes('.')) {
    return { safe: false, reason: 'Single-label hostname blocked' };
  }

  return { safe: true, parsed };
}

async function defaultDnsLookup(hostname: string): Promise<string[]> {
  const records = await dns.lookup(hostname, { all: true, verbatim: true });
  return records.map((r) => r.address);
}

/**
 * Performs full SSRF validation including DNS resolution checks to prevent private-IP
 * targets and DNS rebinding before outbound requests are issued.
 */
export async function assertSafePublicUrl(
  rawUrl: string,
  options?: { dnsLookup?: DnsLookupLike; skipDns?: boolean },
): Promise<{ safe: boolean; url?: URL; reason?: string }> {
  const syncCheck = isSafePublicNewsUrlSync(rawUrl);
  if (!syncCheck.safe || !syncCheck.parsed) {
    return { safe: false, reason: syncCheck.reason };
  }

  const host = syncCheck.parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (net.isIP(host) !== 0 || options?.skipDns) {
    return { safe: true, url: syncCheck.parsed };
  }

  const lookup = options?.dnsLookup ?? defaultDnsLookup;
  try {
    const addresses = await lookup(host);
    if (addresses.length === 0) {
      return { safe: false, reason: `Hostname did not resolve: ${host}` };
    }
    for (const addr of addresses) {
      if (isPrivateOrReservedIp(addr)) {
        return {
          safe: false,
          reason: `Hostname ${host} resolved to private/reserved IP ${addr}`,
        };
      }
    }
    return { safe: true, url: syncCheck.parsed };
  } catch {
    return { safe: false, reason: `DNS resolution failed for ${host}` };
  }
}

function getCleanDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return '';
  }
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  fetchImpl: FetchLike,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, {
      ...init,
      redirect: 'manual',
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Resolves grounding or feed redirect URLs safely (max 3 hops, 5s timeout per hop,
 * SSRF validation on every hop) and returns the final public URL and domain.
 */
export async function resolveFinalUrlSafe(
  rawUrl: string,
  options?: {
    fetchImpl?: FetchLike;
    dnsLookup?: DnsLookupLike;
    skipDns?: boolean;
    timeoutMs?: number;
    maxRedirects?: number;
  },
): Promise<SafeUrlResolution> {
  const fetchImpl = options?.fetchImpl ?? fetch;
  const timeoutMs = options?.timeoutMs ?? NEWS_HTTP_TIMEOUT_MS;
  const maxRedirects = options?.maxRedirects ?? NEWS_MAX_REDIRECTS;

  let currentUrl = rawUrl.trim();
  const initialCheck = await assertSafePublicUrl(currentUrl, {
    dnsLookup: options?.dnsLookup,
    skipDns: options?.skipDns,
  });
  if (!initialCheck.safe || !initialCheck.url) {
    return {
      ok: false,
      finalUrl: currentUrl,
      domain: getCleanDomain(currentUrl),
      status: 0,
      reason: initialCheck.reason ?? 'Unsafe URL',
    };
  }

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    try {
      let res = await fetchWithTimeout(
        currentUrl,
        {
          method: 'HEAD',
          headers: {
            'User-Agent': 'AbhishekGargPortfolioNewsVerifier/1.0',
            Accept: 'text/html,application/xhtml+xml,*/*;q=0.8',
          },
          cache: 'no-store',
        },
        timeoutMs,
        fetchImpl,
      );

      if (res.status === 405 || res.status === 501 || res.status === 403) {
        res = await fetchWithTimeout(
          currentUrl,
          {
            method: 'GET',
            headers: {
              'User-Agent': 'AbhishekGargPortfolioNewsVerifier/1.0',
              Accept: 'text/html,application/xhtml+xml,*/*;q=0.8',
              Range: 'bytes=0-4096',
            },
            cache: 'no-store',
          },
          timeoutMs,
          fetchImpl,
        );
      }

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        if (!location || hop === maxRedirects) {
          return {
            ok: false,
            finalUrl: currentUrl,
            domain: getCleanDomain(currentUrl),
            status: res.status,
            reason: 'Redirect limit exceeded or missing Location header',
          };
        }
        const nextUrl = new URL(location, currentUrl).toString();
        const nextCheck = await assertSafePublicUrl(nextUrl, {
          dnsLookup: options?.dnsLookup,
          skipDns: options?.skipDns,
        });
        if (!nextCheck.safe) {
          return {
            ok: false,
            finalUrl: currentUrl,
            domain: getCleanDomain(currentUrl),
            status: 0,
            reason: nextCheck.reason ?? 'Redirect target blocked',
          };
        }
        currentUrl = nextUrl;
        continue;
      }

      return {
        ok: res.ok,
        finalUrl: currentUrl,
        domain: getCleanDomain(currentUrl),
        status: res.status,
        reason: res.ok ? undefined : `HTTP ${res.status}`,
      };
    } catch (err) {
      return {
        ok: false,
        finalUrl: currentUrl,
        domain: getCleanDomain(currentUrl),
        status: 0,
        reason: err instanceof Error ? err.message : 'Request failed',
      };
    }
  }

  return {
    ok: false,
    finalUrl: currentUrl,
    domain: getCleanDomain(currentUrl),
    status: 0,
    reason: 'Too many redirects',
  };
}

function decodeHtmlEntities(raw: string): string {
  return raw
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex: string) => {
      const code = parseInt(hex, 16);
      return Number.isNaN(code) ? '' : String.fromCodePoint(code);
    })
    .replace(/&#(\d+);/g, (_m, dec: string) => {
      const code = parseInt(dec, 10);
      return Number.isNaN(code) ? '' : String.fromCodePoint(code);
    })
    .replace(/\s+/g, ' ')
    .trim();
}

function extractHtmlMeta(html: string): { title: string; description: string } {
  const ogTitle =
    html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i)?.[1] ??
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i)?.[1] ??
    '';
  const titleTag = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '';
  const descTag =
    html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i)?.[1] ??
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i)?.[1] ??
    html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i)?.[1] ??
    '';

  return {
    title: decodeHtmlEntities(titleTag || ogTitle).slice(0, 300),
    description: decodeHtmlEntities(descTag).slice(0, 500),
  };
}

async function readBodyCapped(response: Response, maxBytes: number): Promise<string> {
  if (!response.body) {
    const text = await response.text();
    return text.slice(0, maxBytes);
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
  return new TextDecoder('utf-8', { fatal: false }).decode(merged);
}

/**
 * Fetches up to 200 KB of a public article page with strict SSRF protection, 5s timeout,
 * and max 3 redirects to extract `<title>` and `<meta name="description">` for verification.
 */
export async function fetchPageHeadSafe(
  rawUrl: string,
  options?: {
    fetchImpl?: FetchLike;
    dnsLookup?: DnsLookupLike;
    skipDns?: boolean;
    timeoutMs?: number;
    maxRedirects?: number;
    maxBytes?: number;
  },
): Promise<SafePageHeadResult> {
  const fetchImpl = options?.fetchImpl ?? fetch;
  const timeoutMs = options?.timeoutMs ?? NEWS_HTTP_TIMEOUT_MS;
  const maxRedirects = options?.maxRedirects ?? NEWS_MAX_REDIRECTS;
  const maxBytes = options?.maxBytes ?? NEWS_MAX_PAGE_BYTES;

  let currentUrl = rawUrl.trim();
  const initialCheck = await assertSafePublicUrl(currentUrl, {
    dnsLookup: options?.dnsLookup,
    skipDns: options?.skipDns,
  });
  if (!initialCheck.safe) {
    return {
      ok: false,
      finalUrl: currentUrl,
      domain: getCleanDomain(currentUrl),
      status: 0,
      title: '',
      description: '',
      reason: initialCheck.reason ?? 'Unsafe URL',
    };
  }

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    try {
      const res = await fetchWithTimeout(
        currentUrl,
        {
          method: 'GET',
          headers: {
            'User-Agent': 'AbhishekGargPortfolioNewsVerifier/1.0',
            Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5',
          },
          cache: 'no-store',
        },
        timeoutMs,
        fetchImpl,
      );

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        if (!location || hop === maxRedirects) {
          return {
            ok: false,
            finalUrl: currentUrl,
            domain: getCleanDomain(currentUrl),
            status: res.status,
            title: '',
            description: '',
            reason: 'Redirect limit exceeded',
          };
        }
        const nextUrl = new URL(location, currentUrl).toString();
        const nextCheck = await assertSafePublicUrl(nextUrl, {
          dnsLookup: options?.dnsLookup,
          skipDns: options?.skipDns,
        });
        if (!nextCheck.safe) {
          return {
            ok: false,
            finalUrl: currentUrl,
            domain: getCleanDomain(currentUrl),
            status: 0,
            title: '',
            description: '',
            reason: nextCheck.reason ?? 'Redirect target blocked',
          };
        }
        currentUrl = nextUrl;
        continue;
      }

      if (!res.ok) {
        return {
          ok: false,
          finalUrl: currentUrl,
          domain: getCleanDomain(currentUrl),
          status: res.status,
          title: '',
          description: '',
          reason: `HTTP ${res.status}`,
        };
      }

      const html = await readBodyCapped(res, maxBytes);
      const meta = extractHtmlMeta(html);
      return {
        ok: true,
        finalUrl: currentUrl,
        domain: getCleanDomain(currentUrl),
        status: res.status,
        title: meta.title,
        description: meta.description,
      };
    } catch (err) {
      return {
        ok: false,
        finalUrl: currentUrl,
        domain: getCleanDomain(currentUrl),
        status: 0,
        title: '',
        description: '',
        reason: err instanceof Error ? err.message : 'Fetch error',
      };
    }
  }

  return {
    ok: false,
    finalUrl: currentUrl,
    domain: getCleanDomain(currentUrl),
    status: 0,
    title: '',
    description: '',
    reason: 'Too many redirects',
  };
}
