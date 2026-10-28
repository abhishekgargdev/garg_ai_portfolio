import dns from 'node:dns/promises';
import net from 'node:net';
import { ERROR_CODES } from '@/constants/errors';
import { AppError } from '@/lib/errors';
import { safeServerFetchText } from '@/lib/security/safe-fetch';

const MAX_FETCH_BYTES = 1_000_000; // 1 MB
const FETCH_TIMEOUT_MS = 10_000;

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
  if (a >= 224) return true; // Multicast / reserved
  return false;
}

function isPrivateIpv6(ip: string): boolean {
  const lower = ip.toLowerCase();
  if (lower === '::1' || lower === '::') return true;
  if (lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd')) return true;
  if (lower.startsWith('::ffff:')) {
    const mappedV4 = lower.slice(7);
    if (net.isIPv4(mappedV4)) return isPrivateIpv4(mappedV4);
  }
  return false;
}

export function isBlockedIpAddress(ip: string): boolean {
  if (net.isIPv4(ip)) return isPrivateIpv4(ip);
  if (net.isIPv6(ip)) return isPrivateIpv6(ip);
  return true;
}

/**
 * Validates that a user-supplied URL is a public http/https URL and does not target
 * localhost, private networks, or cloud metadata endpoints.
 */
export async function assertSafeExternalUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new AppError(ERROR_CODES.VALIDATION_ERROR, 'Please provide a valid job description URL.', 400);
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new AppError(
      ERROR_CODES.VALIDATION_ERROR,
      'Job description URL must use http:// or https://.',
      400,
    );
  }

  if (parsed.username || parsed.password) {
    throw new AppError(
      ERROR_CODES.VALIDATION_ERROR,
      'Job description URL must not include embedded credentials.',
      400,
    );
  }

  const host = parsed.hostname.toLowerCase().replace(/\.$/, '');
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal'
  ) {
    throw new AppError(
      ERROR_CODES.VALIDATION_ERROR,
      'Private or local network URLs are not allowed.',
      400,
    );
  }

  if (net.isIP(host)) {
    if (isBlockedIpAddress(host)) {
      throw new AppError(
        ERROR_CODES.VALIDATION_ERROR,
        'Private or loopback IP addresses are not allowed.',
        400,
      );
    }
    return parsed;
  }

  try {
    const records = await dns.lookup(host, { all: true });
    if (records.length === 0 || records.some((r) => isBlockedIpAddress(r.address))) {
      throw new AppError(
        ERROR_CODES.VALIDATION_ERROR,
        'The job description host resolves to a restricted network address.',
        400,
      );
    }
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(
      ERROR_CODES.VALIDATION_ERROR,
      'Could not resolve job description hostname. Please paste the job description text directly.',
      400,
    );
  }

  return parsed;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_m, code: string) => {
      const n = Number(code);
      return Number.isFinite(n) ? String.fromCharCode(n) : '';
    });
}

/**
 * Converts fetched job posting HTML into clean, structured plain text suitable for AI parsing.
 */
export function stripHtmlToJobText(rawHtml: string): string {
  const withoutBlocks = rawHtml
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<(?:nav|footer|header|aside)\b[^>]*>[\s\S]*?<\/(?:nav|footer|header|aside)>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:p|div|li|h[1-6]|tr|section|article)>/gi, '\n')
    .replace(/<li\b[^>]*>/gi, '- ')
    .replace(/<[^>]+>/g, ' ');

  return decodeHtmlEntities(withoutBlocks)
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, 20_000);
}

/**
 * Fetches a public job description webpage safely from the server with DNS IP validation,
 * manual redirect checks, streaming 1 MB cap, and 10s timeout, then extracts clean text.
 */
export async function fetchAndCleanJobDescriptionUrl(rawUrl: string): Promise<string> {
  const { text: html } = await safeServerFetchText(rawUrl, {
    timeoutMs: FETCH_TIMEOUT_MS,
    maxRedirects: 3,
    maxBytes: MAX_FETCH_BYTES,
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; PortfolioResumeAssistant/1.0)',
      Accept: 'text/html, text/plain;q=0.9',
    },
  });

  const cleaned = stripHtmlToJobText(html);
  if (cleaned.length < 40) {
    throw new AppError(
      ERROR_CODES.VALIDATION_ERROR,
      'The job page returned very little readable text (it may require login or JavaScript). Please paste the JD text directly.',
      400,
    );
  }
  return cleaned;
}
