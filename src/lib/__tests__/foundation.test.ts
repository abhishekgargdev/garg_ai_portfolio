import assert from 'node:assert/strict';
import { escapeRegex, maskSecret, sanitizeUrl } from '@/lib/utils';
import { buildNextVersionHistory } from '@/models/base';
import { renderEmailTemplate } from '@/emails/render';
import { VERSION_HISTORY_LIMIT } from '@/constants/routes';
import { DEFAULT_SECTION_ORDER, DEFAULT_SECTION_VISIBILITY } from '@/constants/sections';
import { resolveOrderedVisibleSections } from '@/services/public-portfolio.service';
import { extractReferrerHost, isBotUserAgent } from '@/services/tracking.service';
import { serializeJsonLd } from '@/lib/seo';
import { buildCloudinaryDownloadUrl, buildCloudinaryImageUrl } from '@/lib/cloudinary-url';
import { getActiveApiCount, http, subscribeApiActivity } from '@/lib/http';
import { computeNormalizedCropRect } from '@/lib/image-crop';
import { profileSchema } from '@/lib/validators/profile';
import { resolveSafeResumeUrl } from '@/services/profile.service';
import profileSample from '@/data/samples/profile.json';
import type { SectionDocumentBase } from '@/types/section';

function makeSampleItem(id: string, sectionKey: string): SectionDocumentBase {
  return {
    _id: id,
    sectionKey,
    status: 'published',
    visible: true,
    order: 0,
    version: 1,
    versions: [],
    createdAt: '2026-11-23T00:00:00.000Z',
    updatedAt: '2026-11-23T00:00:00.000Z',
  };
}

/**
 * Lightweight unit verification suite for core pure foundation, portfolio shell,
 * tracking, Cloudinary URL transformation, and Profile Hero helpers.
 * Run with: npx tsx src/lib/__tests__/foundation.test.ts
 */
async function runTests(): Promise<void> {
  // 1. sanitizeUrl blocks javascript: and data: XSS schemes
  assert.equal(sanitizeUrl('https://abhishekgarg.dev/projects'), 'https://abhishekgarg.dev/projects');
  assert.equal(sanitizeUrl('/admin'), '/admin');
  assert.equal(sanitizeUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeUrl('data:text/html,<script>alert(1)</script>'), '');

  // 2. escapeRegex safely neutralizes metacharacters
  assert.equal(escapeRegex('c++ (node.js)?'), 'c\\+\\+ \\(node\\.js\\)\\?');

  // 3. maskSecret never exposes full API key
  assert.equal(maskSecret('gemini', 0, 'AIzaSyFakeKey1234'), 'gemini:#1-***1234');

  // 4. buildNextVersionHistory caps snapshots at VERSION_HISTORY_LIMIT
  let versions: Array<{ version: number; savedAt: string; data: Record<string, unknown> }> = [];
  let currentVersion = 1;
  const totalSaves = VERSION_HISTORY_LIMIT + 3;
  for (let i = 0; i < totalSaves; i += 1) {
    const res = buildNextVersionHistory(versions, currentVersion, { title: `v${currentVersion}` });
    versions = res.nextVersions;
    currentVersion = res.nextVersion;
  }
  assert.equal(versions.length, VERSION_HISTORY_LIMIT);
  assert.equal(versions[0].version, totalSaves - VERSION_HISTORY_LIMIT + 1);
  assert.equal(versions[versions.length - 1].version, totalSaves);

  // 5. EJS template renderer escapes untrusted HTML input
  const rendered = renderEmailTemplate('contact-confirmation', {
    name: '<script>alert(1)</script>',
    subject: 'Hello',
    receivedAt: '2026-11-23',
  });
  assert.ok(!rendered.includes('<script>alert(1)</script>'));
  assert.ok(rendered.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));

  // 6. resolveOrderedVisibleSections respects custom order and strips hidden or empty sections
  const ordered = resolveOrderedVisibleSections(
    ['projects', 'about', 'skills', ...DEFAULT_SECTION_ORDER],
    { ...DEFAULT_SECTION_VISIBILITY, about: false },
    {
      about: [makeSampleItem('1', 'about')],
      projects: [makeSampleItem('2', 'projects')],
      skills: [makeSampleItem('3', 'skills')],
      articles: [],
    },
  );
  assert.deepEqual(
    ordered.map((s) => s.key),
    ['projects', 'skills'],
  );

  // 7. isBotUserAgent filters known crawlers and allows normal browsers
  assert.equal(isBotUserAgent('Googlebot/2.1 (+http://www.google.com/bot.html)'), true);
  assert.equal(isBotUserAgent('curl/8.4.0'), true);
  assert.equal(
    isBotUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 Chrome/130.0'),
    false,
  );

  // 8. extractReferrerHost strips paths/query strings and rejects invalid schemes
  assert.equal(extractReferrerHost('https://www.linkedin.com/in/someone?utm=1'), 'www.linkedin.com');
  assert.equal(extractReferrerHost('javascript:alert(1)'), null);
  assert.equal(extractReferrerHost(''), null);

  // 9. serializeJsonLd neutralizes </script> injection sequences
  const safeJson = serializeJsonLd({ name: '</script><script>alert(1)</script>' });
  assert.ok(!safeJson.includes('</script>'));
  assert.ok(safeJson.includes('\\u003c/script\\u003e'));

  // 10. profile.json sample validates cleanly against profileSchema
  const parsedProfile = profileSchema.parse(profileSample);
  assert.equal(parsedProfile.fullName, 'Abhishek Garg');
  assert.equal(parsedProfile.orbitTech.length, 9);

  // 11. Cloudinary URL transform injects f_auto, q_auto, width and leaves local assets untouched
  assert.equal(
    buildCloudinaryImageUrl('https://res.cloudinary.com/demo/image/upload/v1/avatar.jpg', {
      width: 512,
      crop: 'fill',
      gravity: 'face',
    }),
    'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,w_512,c_fill,g_face/v1/avatar.jpg',
  );
  assert.equal(buildCloudinaryImageUrl('/images/profile-avatar.jpg', { width: 512 }), '/images/profile-avatar.jpg');
  assert.equal(
    buildCloudinaryDownloadUrl('https://res.cloudinary.com/demo/raw/upload/v1/resume.pdf'),
    'https://res.cloudinary.com/demo/raw/upload/fl_attachment:Abhishek-Garg-Resume/v1/resume.pdf',
  );

  // 12. resolveSafeResumeUrl rejects TODO-VERIFY, javascript:, and disabled state
  assert.equal(resolveSafeResumeUrl('TODO-VERIFY: https://res.cloudinary.com/demo/raw/upload/r.pdf', true), null);
  assert.equal(resolveSafeResumeUrl('javascript:alert(1)', true), null);
  assert.equal(resolveSafeResumeUrl('https://res.cloudinary.com/demo/raw/upload/v1/r.pdf', false), null);
  assert.equal(
    resolveSafeResumeUrl('https://res.cloudinary.com/demo/raw/upload/v1/r.pdf', true),
    'https://res.cloudinary.com/demo/raw/upload/fl_attachment:Abhishek-Garg-Resume/v1/r.pdf',
  );

  // 13. computeNormalizedCropRect aligns top/face or bottom inside target aspect ratio
  const topFaceCrop = computeNormalizedCropRect({
    imgW: 1600,
    imgH: 900,
    targetRatio: 1,
    panX: 50,
    panY: 0,
    zoom: 1,
  });
  assert.equal(topFaceCrop.srcW, 900);
  assert.equal(topFaceCrop.srcH, 900);
  assert.equal(topFaceCrop.srcX, 350);
  assert.equal(topFaceCrop.srcY, 0);

  const zoomedCrop = computeNormalizedCropRect({
    imgW: 1000,
    imgH: 1000,
    targetRatio: 1,
    panX: 50,
    panY: 20,
    zoom: 2,
  });
  assert.equal(zoomedCrop.srcW, 500);
  assert.equal(zoomedCrop.srcH, 500);
  assert.equal(zoomedCrop.srcX, 250);
  assert.equal(zoomedCrop.srcY, 100);

  // 14. HTTP API activity tracker toggles active count cleanly around requests
  assert.equal(getActiveApiCount(), 0);
  const counts: number[] = [];
  const unsub = subscribeApiActivity((count) => counts.push(count));
  const origFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(JSON.stringify({ success: true, data: { ok: true }, error: null, meta: {} }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    })) as typeof fetch;
  try {
    await http.get('/api/health');
    assert.deepEqual(counts, [1, 0]);
    assert.equal(getActiveApiCount(), 0);
  } finally {
    globalThis.fetch = origFetch;
    unsub();
  }

  process.stdout.write('All foundation, public shell & hero unit tests passed (14/14).\n');
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
