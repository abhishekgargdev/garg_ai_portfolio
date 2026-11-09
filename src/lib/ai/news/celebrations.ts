import { getPublicSiteUrl } from '@/config/env';
import { NEWS_SUMMARY_MAX_WORDS } from '@/constants/news';
import { computeUrlHash, truncateWords } from '@/lib/ai/news/scoring';
import { generate } from '@/lib/ai/router';
import { getBuiltinUpcomingCelebrations } from '@/lib/linkedin/sources/celebrations';
import { newsCelebrationAngleSchema } from '@/lib/validators/news';
import type { UpsertNewsIdeaInput } from '@/repositories/news.repository';

/**
 * Generates upcoming celebration-day cards strictly from the built-in deterministic calendar
 * (next 14 days). AI is only used to craft a warm wish and professional LinkedIn angle —
 * never to invent or guess dates.
 */
export async function buildCelebrationNewsItems(
  referenceDate: Date = new Date(),
  skipAi = false,
): Promise<UpsertNewsIdeaInput[]> {
  const upcoming = getBuiltinUpcomingCelebrations(14, referenceDate);
  if (upcoming.length === 0) return [];

  const aiAngles = new Map<string, { wish: string; whyItMatters: string; postAngle: string }>();

  if (!skipAi) {
    try {
      const prompt = [
        'Write a warm, respectful wish and a grounded professional engineering LinkedIn angle for each upcoming observance below.',
        'Do NOT change any date or invent historical claims.',
        'Return JSON: { "items": [{ "id": string, "wish": string, "whyItMatters": string, "postAngle": string }] }.',
        '',
        ...upcoming.map(
          (c) => `- id: ${c.id} | title: ${c.title} | date: ${c.date} | context: ${c.summary}`,
        ),
      ].join('\n');

      const result = await generate({
        task: 'content-suggest',
        system:
          'You write concise, authentic celebration-day LinkedIn angles for a Senior AI & Full Stack Engineer in India.',
        prompt,
        json: newsCelebrationAngleSchema,
        temperature: 0.4,
      });

      for (const row of result.data?.items ?? []) {
        aiAngles.set(row.id, {
          wish: row.wish,
          whyItMatters: row.whyItMatters,
          postAngle: row.postAngle,
        });
      }
    } catch {
      // Deterministic celebration angles below remain intact if AI is offline
    }
  }

  const siteUrl = getPublicSiteUrl().replace(/\/+$/, '');
  const nowIso = referenceDate.toISOString();

  return upcoming.map((c) => {
    const angle = aiAngles.get(c.id);
    const canonicalRefUrl = `${siteUrl}/#celebration-${encodeURIComponent(c.id)}-${c.date}`;
    const summaryText = angle?.wish
      ? truncateWords(`${c.date} (${c.daysAway === 0 ? 'Today' : `in ${c.daysAway} day${c.daysAway === 1 ? '' : 's'}`}): ${angle.wish}`, NEWS_SUMMARY_MAX_WORDS)
      : truncateWords(`${c.date}: ${c.summary}`, NEWS_SUMMARY_MAX_WORDS);

    return {
      urlHash: computeUrlHash(canonicalRefUrl),
      sourceType: 'celebration',
      title: `${c.title} (${c.date})`,
      summary: summaryText,
      sourceName: 'Verified Celebration Calendar',
      sourceUrl: canonicalRefUrl,
      finalUrl: canonicalRefUrl,
      domain: 'calendar.builtin',
      publishedAt: `${c.date}T00:00:00.000Z`,
      category: 'celebration',
      whyItMatters:
        angle?.whyItMatters ??
        'Timely community moments strengthen authentic connection with engineering peers and leaders.',
      postAngle:
        angle?.postAngle ??
        `Share a thoughtful ${c.title} reflection connecting craftsmanship, continuous learning, and team collaboration.`,
      score: Math.max(70, 94 - c.daysAway * 2),
      verified: true, // Dates come strictly from the deterministic built-in calendar
      provider: 'builtin-calendar',
      fetchedAt: nowIso,
      companyId: null,
      companyName: null,
      groundingQueries: [],
    };
  });
}
