import type { AuditDiffEntry, SeoScoreHint, UpdateSeoConfigInput } from '@/types/system';

const SENSITIVE_BACKUP_KEYS = new Set([
  'claimedAdminPasswordHash',
  'twoFactorSecretEncrypted',
  'accessTokenEncrypted',
  'refreshTokenEncrypted',
  '__proto__',
  'constructor',
  'prototype',
]);

/**
 * Computes field-level before/after diffs between two plain objects for AuditLog inspection.
 */
export function computeObjectDiff(
  before: Record<string, unknown> | null | undefined,
  after: Record<string, unknown> | null | undefined,
): AuditDiffEntry[] {
  if (!before && !after) return [];
  const left = before ?? {};
  const right = after ?? {};
  const allKeys = Array.from(new Set([...Object.keys(left), ...Object.keys(right)])).sort();
  const diffs: AuditDiffEntry[] = [];

  for (const field of allKeys) {
    if (SENSITIVE_BACKUP_KEYS.has(field)) continue;
    const prev = left[field];
    const next = right[field];
    const prevJson = JSON.stringify(prev);
    const nextJson = JSON.stringify(next);
    if (prevJson === nextJson) continue;

    if (prev === undefined) {
      diffs.push({ field, before: null, after: next, changeType: 'added' });
    } else if (next === undefined) {
      diffs.push({ field, before: prev, after: null, changeType: 'removed' });
    } else {
      diffs.push({ field, before: prev, after: next, changeType: 'changed' });
    }
  }

  return diffs;
}

/**
 * Evaluates SEO completeness and returns a 0-100 score alongside actionable hints.
 */
export function calculateSeoScore(config: UpdateSeoConfigInput): {
  score: number;
  hints: SeoScoreHint[];
} {
  const hints: SeoScoreHint[] = [];

  const titleLen = config.global.title.trim().length;
  const titlePass = titleLen >= 30 && titleLen <= 60;
  hints.push({
    id: 'global-title-length',
    category: 'meta',
    severity: titlePass ? 'pass' : titleLen >= 15 && titleLen <= 75 ? 'warning' : 'error',
    message: titlePass
      ? `Global title length (${titleLen} chars) is ideal for Google snippets (30-60).`
      : `Global title is ${titleLen} chars; aim for 30-60 characters to avoid truncation.`,
    points: titlePass ? 18 : titleLen >= 15 ? 10 : 0,
    maxPoints: 18,
  });

  const descLen = config.global.description.trim().length;
  const descPass = descLen >= 120 && descLen <= 160;
  hints.push({
    id: 'global-desc-length',
    category: 'meta',
    severity: descPass ? 'pass' : descLen >= 70 && descLen <= 200 ? 'warning' : 'error',
    message: descPass
      ? `Meta description (${descLen} chars) hits the optimal 120-160 character target.`
      : `Meta description is ${descLen} chars; aim for 120-160 characters for rich search previews.`,
    points: descPass ? 18 : descLen >= 70 ? 10 : 0,
    maxPoints: 18,
  });

  const hasOgImage = Boolean(config.global.ogImage.trim());
  hints.push({
    id: 'og-image',
    category: 'social',
    severity: hasOgImage ? 'pass' : 'error',
    message: hasOgImage
      ? 'OpenGraph social share image is configured.'
      : 'Add a 1200x630 OpenGraph image for LinkedIn, X, and Slack previews.',
    points: hasOgImage ? 14 : 0,
    maxPoints: 14,
  });

  const hasTwitterCard = config.global.twitterCard === 'summary_large_image';
  hints.push({
    id: 'twitter-card',
    category: 'social',
    severity: hasTwitterCard ? 'pass' : 'warning',
    message: hasTwitterCard
      ? 'Twitter/X card uses summary_large_image for maximum click-through rate.'
      : 'Switch Twitter card to summary_large_image for higher visibility on X.',
    points: hasTwitterCard ? 10 : 6,
    maxPoints: 10,
  });

  const hasJsonLdCore =
    config.jsonLd.name.trim().length > 1 &&
    config.jsonLd.jobTitle.trim().length > 1 &&
    config.jsonLd.knowsAbout.length >= 3;
  hints.push({
    id: 'json-ld-person',
    category: 'structured-data',
    severity: hasJsonLdCore ? 'pass' : 'warning',
    message: hasJsonLdCore
      ? 'Schema.org Person JSON-LD includes name, role, and core expertise.'
      : 'Populate JSON-LD Person name, jobTitle, and at least 3 knowsAbout skills.',
    points: hasJsonLdCore ? 15 : 6,
    maxPoints: 15,
  });

  const verifiedSameAs = config.jsonLd.sameAs.filter(
    (url) => url.startsWith('https://') && !url.includes('TODO-VERIFY'),
  );
  hints.push({
    id: 'json-ld-same-as',
    category: 'structured-data',
    severity: verifiedSameAs.length >= 2 ? 'pass' : 'warning',
    message:
      verifiedSameAs.length >= 2
        ? `${verifiedSameAs.length} verified social profile links connected in JSON-LD sameAs.`
        : 'Add at least 2 verified HTTPS links (GitHub, LinkedIn) to JSON-LD sameAs.',
    points: verifiedSameAs.length >= 2 ? 10 : verifiedSameAs.length === 1 ? 5 : 0,
    maxPoints: 10,
  });

  const indexingOk = config.robots.allowIndexing && config.robots.disallowPaths.includes('/admin');
  hints.push({
    id: 'robots-config',
    category: 'technical',
    severity: indexingOk ? 'pass' : 'warning',
    message: indexingOk
      ? 'Robots allows public crawling while protecting /admin routes.'
      : 'Ensure public indexing is enabled and /admin is disallowed in robots.txt.',
    points: indexingOk ? 15 : 5,
    maxPoints: 15,
  });

  const score = Math.min(
    100,
    hints.reduce((sum, item) => sum + item.points, 0),
  );

  return { score, hints };
}

/**
 * Escapes a single CSV field and neutralizes spreadsheet formula prefixes (=, +, -, @, tab, CR).
 */
export function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/**
 * Builds a RFC-4180 CSV string with formula-injection protection from analytics rows.
 */
export function buildAnalyticsCsv(
  rows: Array<{
    createdAt: string;
    eventType: string;
    path: string;
    country: string;
    deviceType: string;
    referrerHost: string | null;
    ipHash: string;
  }>,
): string {
  const header = ['Timestamp', 'Event', 'Path', 'Country', 'Device', 'Referrer', 'IP Hash'];
  const lines = [
    header.map(escapeCsvCell).join(','),
    ...rows.map((r) =>
      [
        r.createdAt,
        r.eventType,
        r.path,
        r.country,
        r.deviceType,
        r.referrerHost ?? 'direct',
        r.ipHash,
      ]
        .map(escapeCsvCell)
        .join(','),
    ),
  ];
  return lines.join('\n');
}

/**
 * Strips prototype-pollution keys and sensitive credential fields before backup export/import.
 */
export function sanitizeBackupDocument(doc: Record<string, unknown>): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(doc)) {
    if (SENSITIVE_BACKUP_KEYS.has(key)) continue;
    if (value && typeof value === 'object' && !Array.isArray(value) && !(value instanceof Date)) {
      clean[key] = sanitizeBackupDocument(value as Record<string, unknown>);
    } else {
      clean[key] = value;
    }
  }
  return clean;
}

/**
 * Builds a Cloudinary transformation preview URL (width, quality, auto format) for image assets.
 */
export function buildOptimizedCloudinaryUrl(
  originalUrl: string,
  options: { width?: number; quality?: string; format?: string },
): string {
  if (!originalUrl.includes('/image/upload/')) {
    return originalUrl;
  }
  const transforms: string[] = [];
  if (options.format && options.format !== 'original') {
    transforms.push(`f_${options.format}`);
  }
  if (options.quality && options.quality !== 'original') {
    transforms.push(`q_${options.quality}`);
  }
  if (options.width && Number.isFinite(options.width) && options.width > 0) {
    transforms.push(`w_${Math.round(options.width)}`, 'c_limit');
  }
  if (transforms.length === 0) return originalUrl;
  return originalUrl.replace('/image/upload/', `/image/upload/${transforms.join(',')}/`);
}
