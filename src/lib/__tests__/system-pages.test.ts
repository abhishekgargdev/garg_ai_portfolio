import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_AI_TASK_CONFIGS } from '@/constants/system';
import {
  buildAnalyticsCsv,
  buildOptimizedCloudinaryUrl,
  calculateSeoScore,
  computeObjectDiff,
  escapeCsvCell,
  sanitizeBackupDocument,
} from '@/lib/system/helpers';
import {
  aiRoutingUpdateSchema,
  backupImportPayloadSchema,
  twoFactorActionSchema,
  updateSeoConfigSchema,
} from '@/lib/validators/system';

test('computeObjectDiff detects added, removed, changed fields and skips sensitive keys', () => {
  const diffs = computeObjectDiff(
    {
      siteName: 'Abhishek Garg',
      maintenanceMode: false,
      legacyField: 'old',
      twoFactorSecretEncrypted: 'secret-a',
    },
    {
      siteName: 'Abhishek Garg',
      maintenanceMode: true,
      newField: 'added-val',
      twoFactorSecretEncrypted: 'secret-b',
    },
  );

  assert.equal(diffs.length, 3);
  assert.deepEqual(
    diffs.map((d) => [d.field, d.changeType]),
    [
      ['legacyField', 'removed'],
      ['maintenanceMode', 'changed'],
      ['newField', 'added'],
    ],
  );
});

test('calculateSeoScore awards 100 for optimal SEO config and flags missing fields', () => {
  const optimal = calculateSeoScore({
    global: {
      title: 'Abhishek Garg — Senior AI & Full Stack Engineer',
      description:
        'Portfolio of Abhishek Garg, Senior AI and Full Stack Engineer building production Next.js, TypeScript, Node.js, and LLM systems at scale.',
      keywords: ['Next.js', 'TypeScript', 'AI Engineer'],
      ogImage: 'https://res.cloudinary.com/demo/image/upload/og.png',
      canonicalBase: 'https://abhishekgarg.dev',
      twitterCard: 'summary_large_image',
      twitterHandle: '@abhishekgarg',
      jobTitle: 'Senior AI / Full Stack Engineer',
    },
    pages: [],
    jsonLd: {
      name: 'Abhishek Garg',
      jobTitle: 'Senior AI / Full Stack Engineer',
      url: 'https://abhishekgarg.dev',
      image: 'https://res.cloudinary.com/demo/image/upload/avatar.png',
      email: 'abhishekgarg959@gmail.com',
      description: 'Senior AI & Full Stack Engineer.',
      worksFor: 'Independent',
      addressLocality: 'India',
      sameAs: ['https://github.com/abhishek', 'https://linkedin.com/in/abhishek'],
      knowsAbout: ['Next.js', 'TypeScript', 'LLM Integrations'],
    },
    robots: {
      allowIndexing: true,
      disallowPaths: ['/admin', '/api/admin'],
      customRules: '',
    },
  });

  assert.equal(optimal.score, 100);
  assert.ok(optimal.hints.every((h) => h.severity === 'pass'));

  const weak = calculateSeoScore({
    global: {
      title: 'Hi',
      description: 'Short',
      keywords: [],
      ogImage: '',
      canonicalBase: '',
      twitterCard: 'summary',
      twitterHandle: '',
      jobTitle: 'Engineer',
    },
    pages: [],
    jsonLd: {
      name: '',
      jobTitle: '',
      url: '',
      image: '',
      email: '',
      description: '',
      worksFor: '',
      addressLocality: '',
      sameAs: [],
      knowsAbout: [],
    },
    robots: {
      allowIndexing: false,
      disallowPaths: [],
      customRules: '',
    },
  });

  assert.ok(weak.score < 30);
  assert.ok(weak.hints.some((h) => h.severity === 'error'));
});

test('escapeCsvCell and buildAnalyticsCsv neutralize formula prefixes and escape commas', () => {
  assert.equal(escapeCsvCell('=CMD()'), "'=CMD()");
  assert.equal(escapeCsvCell('+123'), "'+123");
  assert.equal(escapeCsvCell('-1+1'), "'-1+1");
  assert.equal(escapeCsvCell('@SUM(A1)'), "'@SUM(A1)");
  assert.equal(escapeCsvCell('hello, "world"'), '"hello, ""world"""');

  const csv = buildAnalyticsCsv([
    {
      createdAt: '2026-11-26T00:00:00.000Z',
      eventType: 'page_view',
      path: '/projects',
      country: 'IN',
      deviceType: 'desktop',
      referrerHost: '=HYPERLINK("http://bad")',
      ipHash: 'abc123',
    },
  ]);

  assert.ok(csv.includes('Timestamp,Event,Path,Country,Device,Referrer,IP Hash'));
  assert.ok(csv.includes(`"'=HYPERLINK(""http://bad"")"`));
});

test('sanitizeBackupDocument strips credential secrets and prototype pollution keys recursively', () => {
  const dirty = JSON.parse(
    '{"siteName":"Abhishek","claimedAdminPasswordHash":"hash","twoFactorSecretEncrypted":"enc","refreshTokenEncrypted":"tok","nested":{"__proto__":{"polluted":true},"safe":1}}',
  ) as Record<string, unknown>;

  const clean = sanitizeBackupDocument(dirty);
  assert.equal(clean.siteName, 'Abhishek');
  assert.equal('claimedAdminPasswordHash' in clean, false);
  assert.equal('twoFactorSecretEncrypted' in clean, false);
  assert.equal('refreshTokenEncrypted' in clean, false);
  const nested = clean.nested as Record<string, unknown>;
  assert.equal(nested.safe, 1);
  assert.equal(Object.prototype.hasOwnProperty.call(nested, '__proto__'), false);
});

test('buildOptimizedCloudinaryUrl inserts transform segment safely', () => {
  const out = buildOptimizedCloudinaryUrl(
    'https://res.cloudinary.com/demo/image/upload/v123/portfolio/hero.png',
    { width: 800, quality: 'auto', format: 'auto' },
  );
  assert.equal(
    out,
    'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,w_800,c_limit/v123/portfolio/hero.png',
  );
  assert.equal(
    buildOptimizedCloudinaryUrl('https://picsum.photos/seed/a/1200/800', { width: 600 }),
    'https://picsum.photos/seed/a/1200/800',
  );
});

test('system Zod validators accept valid inputs and reject invalid payloads', () => {
  assert.ok(
    aiRoutingUpdateSchema.safeParse({
      tasks: DEFAULT_AI_TASK_CONFIGS,
      cooldownMinutes: 10,
    }).success,
  );
  assert.equal(
    twoFactorActionSchema.safeParse({ action: 'verify', code: '123456' }).success,
    true,
  );
  assert.equal(
    twoFactorActionSchema.safeParse({ action: 'verify', code: 'abc' }).success,
    false,
  );
  assert.equal(
    backupImportPayloadSchema.safeParse({
      dryRun: true,
      mode: 'merge',
      backup: {
        schemaVersion: '1.0.0',
        exportedAt: '2026-11-26T00:00:00.000Z',
        collections: { projects: [] },
      },
    }).success,
    true,
  );
  assert.equal(
    updateSeoConfigSchema.safeParse({
      global: {
        title: 'Valid Portfolio Title',
        description: 'Valid portfolio description for search engines.',
        keywords: ['Next.js'],
        ogImage: '/opengraph-image',
        canonicalBase: '',
        twitterCard: 'summary_large_image',
        twitterHandle: '',
        jobTitle: 'Senior AI / Full Stack Engineer',
      },
      pages: [],
      jsonLd: {
        name: 'Abhishek Garg',
        jobTitle: 'Senior AI / Full Stack Engineer',
        url: '',
        image: '',
        email: '',
        description: '',
        worksFor: '',
        addressLocality: '',
        sameAs: [],
        knowsAbout: ['Next.js'],
      },
      robots: { allowIndexing: true, disallowPaths: ['/admin'], customRules: '' },
    }).success,
    true,
  );
});
